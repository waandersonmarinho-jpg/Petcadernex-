-- =====================================================================
-- PetCadernex — Moderação
-- Moderadores (tabela própria, sem acesso pelo app), registro de ações,
-- suspensão de contas e funções do painel: números do app, mapa dos
-- profissionais, verificações, usuários, atendimentos, avaliações e taxas.
-- =====================================================================

create table if not exists public.moderadores (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  criado_em  timestamptz not null default now()
);
alter table public.moderadores add column if not exists ativo boolean not null default true;
alter table public.moderadores enable row level security;   -- sem políticas: só via funções

create or replace function public.eh_moderador()
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from moderadores where profile_id = auth.uid() and ativo);
$$;
revoke execute on function public.eh_moderador from public, anon;
grant execute on function public.eh_moderador to authenticated;

-- Registro de tudo que um moderador faz (auditoria)
create table if not exists public.mod_log (
  id            bigint generated always as identity primary key,
  moderador_id  uuid references public.profiles(id) on delete set null,
  acao          text not null,
  alvo          text,
  detalhe       text,
  criado_em     timestamptz not null default now()
);
alter table public.mod_log enable row level security;

create or replace function public.mod_registrar(p_acao text, p_alvo text, p_detalhe text)
returns void language sql security definer set search_path = public as $$
  insert into mod_log (moderador_id, acao, alvo, detalhe) values (auth.uid(), p_acao, p_alvo, p_detalhe);
$$;
revoke execute on function public.mod_registrar from public, anon, authenticated;

create or replace function public.mod_exigir()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not exists(select 1 from moderadores where profile_id = auth.uid() and ativo) then
    raise exception 'Acesso só para moderadores';
  end if;
end $$;
revoke execute on function public.mod_exigir from public, anon, authenticated;

-- Suspensão
alter table public.profiles add column if not exists suspenso_ate timestamptz;
alter table public.profiles add column if not exists suspenso_motivo text;

-- Usuário comum não muda o próprio tipo nem a suspensão
create or replace function public.proteger_campos_perfil()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (new.tipo is distinct from old.tipo
      or new.suspenso_ate is distinct from old.suspenso_ate
      or new.suspenso_motivo is distinct from old.suspenso_motivo)
     and auth.uid() is not null
     and not exists(select 1 from moderadores where profile_id = auth.uid() and ativo) then
    raise exception 'Sem permissão para alterar este campo';
  end if;
  return new;
end $$;
drop trigger if exists trg_proteger_campos_perfil on public.profiles;
create trigger trg_proteger_campos_perfil before update on public.profiles
  for each row execute function public.proteger_campos_perfil();
revoke execute on function public.proteger_campos_perfil() from public, anon, authenticated;

-- Profissional suspenso (ou excluído) não consegue se reativar
create or replace function public.bloquear_excluido()
returns trigger language plpgsql as $$
begin
  if new.ativa and exists(select 1 from profiles where id = new.profile_id
                          and (excluido_em is not null or suspenso_ate > now())) then
    new.ativa := false;
  end if;
  return new;
end $$;
revoke execute on function public.bloquear_excluido() from public, anon, authenticated;

-- Moderador vê as fotos de verificação
drop policy if exists "documentos leitura moderador" on storage.objects;
create policy "documentos leitura moderador" on storage.objects for select to authenticated
  using (bucket_id = 'documentos' and public.eh_moderador());

-- ------------------------------------------------------------------
-- Números do app
create or replace function public.mod_painel()
returns json language plpgsql stable security definer set search_path = public as $$
declare r json;
begin
  perform mod_exigir();
  select json_build_object(
    'tutores',            (select count(*) from profiles where tipo = 'tutor' and excluido_em is null),
    'profissionais',      (select count(*) from profiles where tipo = 'cuidadora' and excluido_em is null),
    'dog_walkers',        (select count(*) from cuidadoras c join profiles p on p.id = c.profile_id
                            where p.excluido_em is null and 'dog_walker' = any(c.categorias)),
    'pet_sitters',        (select count(*) from cuidadoras c join profiles p on p.id = c.profile_id
                            where p.excluido_em is null and 'pet_sitter' = any(c.categorias)),
    'verificados',        (select count(*) from cuidadoras where verificada),
    'disponiveis',        (select count(*) from cuidadoras c join profiles p on p.id = c.profile_id
                            where c.ativa and c.verificada and p.excluido_em is null
                              and coalesce(p.suspenso_ate, now() - interval '1 s') < now()),
    'online_agora',       (select count(*) from cuidadoras_online where atualizado_em > now() - interval '10 minutes'),
    'suspensos',          (select count(*) from profiles where suspenso_ate > now()),
    'pets',               (select count(*) from pets),
    'novos_7_dias',       (select count(*) from profiles where created_at > now() - interval '7 days'),
    'verif_pendentes',    (select count(*) from verificacoes where status = 'pendente'),
    'agendamentos',       (select count(*) from agendamentos),
    'agend_hoje',         (select count(*) from agendamentos where inicio::date = (now() at time zone 'America/Sao_Paulo')::date),
    'em_andamento',       (select count(*) from agendamentos where status = 'em_andamento'),
    'disputas',           (select count(*) from agendamentos where status = 'disputa'),
    'pago_total',         (select coalesce(sum(valor_centavos), 0) from pagamentos where status = 'pago'),
    'receita_plataforma', (select coalesce(sum(valor_centavos - repasse_centavos), 0) from pagamentos where status = 'pago'),
    'repasses_erro',      (select count(*) from pagamentos where repasse_status = 'erro')
  ) into r;
  return r;
end $$;

-- Mapa dos profissionais: base exata (endereço) e posição ao vivo
create or replace function public.mod_mapa()
returns table (id uuid, nome text, foto_url text, categorias text[], verificada boolean, ativa boolean,
               suspenso boolean, nota_media numeric, raio_km numeric, telefone text, bairro text, cidade text,
               base_lat double precision, base_lng double precision,
               online boolean, on_lat double precision, on_lng double precision, visto_em timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform mod_exigir();
  return query
  select p.id, p.nome, p.foto_url, c.categorias, c.verificada, c.ativa, coalesce(p.suspenso_ate > now(), false),
         c.nota_media, c.raio_km, d.telefone, d.bairro, d.cidade, d.lat, d.lng,
         (o.atualizado_em > now() - interval '10 minutes'), o.lat, o.lng, o.atualizado_em
    from cuidadoras c
    join profiles p on p.id = c.profile_id
    left join dados_privados d on d.id = c.profile_id
    left join cuidadoras_online o on o.cuidadora_id = c.profile_id
   where p.excluido_em is null;
end $$;

-- Usuários
create or replace function public.mod_usuarios(p_busca text default null, p_tipo text default null)
returns table (id uuid, nome text, email text, tipo text, telefone text, cidade text, criado_em timestamptz,
               suspenso_ate timestamptz, suspenso_motivo text, verificada boolean, ativa boolean,
               nota numeric, moderador boolean, agendamentos bigint)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  perform mod_exigir();
  return query
  select p.id, p.nome, u.email::text, p.tipo, d.telefone, d.cidade, p.created_at, p.suspenso_ate, p.suspenso_motivo,
         c.verificada, c.ativa, c.nota_media,
         exists(select 1 from moderadores m where m.profile_id = p.id and m.ativo),
         (select count(*) from agendamentos a where p.id in (a.tutor_id, a.cuidadora_id))
    from profiles p
    join auth.users u on u.id = p.id
    left join dados_privados d on d.id = p.id
    left join cuidadoras c on c.profile_id = p.id
   where p.excluido_em is null
     and (p_tipo is null or p.tipo = p_tipo)
     and (p_busca is null or p_busca = '' or p.nome ilike '%' || p_busca || '%' or u.email ilike '%' || p_busca || '%'
          or d.telefone ilike '%' || p_busca || '%')
   order by p.created_at desc
   limit 300;
end $$;

create or replace function public.mod_suspender(p_id uuid, p_dias int, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform mod_exigir();
  if p_id = auth.uid() then raise exception 'Você não pode suspender a própria conta'; end if;
  update profiles set suspenso_ate = case when p_dias is null or p_dias <= 0 then 'infinity'::timestamptz
                                          else now() + make_interval(days => p_dias) end,
                      suspenso_motivo = nullif(trim(p_motivo), '')
   where id = p_id;
  update cuidadoras set ativa = false where profile_id = p_id;   -- some do mapa e da busca
  perform mod_registrar('suspender', p_id::text, coalesce(p_dias::text, 'indeterminado') || ' dias · ' || coalesce(p_motivo, ''));
end $$;

create or replace function public.mod_reativar(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform mod_exigir();
  update profiles set suspenso_ate = null, suspenso_motivo = null where id = p_id;
  update cuidadoras set ativa = true where profile_id = p_id;
  perform mod_registrar('reativar', p_id::text, null);
end $$;

create or replace function public.mod_definir_moderador(p_id uuid, p_sim boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform mod_exigir();
  if p_id = auth.uid() and not p_sim then raise exception 'Você não pode remover a si mesmo'; end if;
  insert into moderadores (profile_id, ativo) values (p_id, p_sim)
    on conflict (profile_id) do update set ativo = excluded.ativo;
  perform mod_registrar(case when p_sim then 'dar_moderador' else 'tirar_moderador' end, p_id::text, null);
end $$;

-- Verificação de identidade
create or replace function public.mod_verificacoes(p_status text default 'pendente')
returns table (profile_id uuid, nome text, email text, selfie_caminho text, documento_caminho text,
               tipo_documento text, status text, motivo text, enviado_em timestamptz)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  perform mod_exigir();
  return query
  select v.profile_id, p.nome, u.email::text, v.selfie_caminho, v.documento_caminho, v.tipo_documento,
         v.status, v.motivo, v.enviado_em
    from verificacoes v join profiles p on p.id = v.profile_id join auth.users u on u.id = v.profile_id
   where p_status is null or v.status = p_status
   order by v.enviado_em;
end $$;

create or replace function public.mod_decidir_verificacao(p_id uuid, p_aprovar boolean, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform mod_exigir();
  update verificacoes set status = case when p_aprovar then 'aprovado' else 'recusado' end,
         motivo = case when p_aprovar then null else nullif(trim(p_motivo), '') end, analisado_em = now()
   where profile_id = p_id;
  if not found then raise exception 'Este profissional ainda não enviou selfie e documento'; end if;
  perform mod_registrar(case when p_aprovar then 'aprovar_verificacao' else 'recusar_verificacao' end, p_id::text, p_motivo);
end $$;

-- Liberar ou tirar o selo "verificado" direto (ex.: verificação feita pessoalmente)
create or replace function public.mod_definir_verificada(p_id uuid, p_sim boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform mod_exigir();
  update cuidadoras set verificada = p_sim where profile_id = p_id;
  update verificacoes set status = case when p_sim then 'aprovado' else 'pendente' end, analisado_em = now()
   where profile_id = p_id;
  perform mod_registrar(case when p_sim then 'verificar_direto' else 'tirar_verificacao' end, p_id::text, null);
end $$;

-- Atendimentos e pagamentos
create or replace function public.mod_agendamentos(p_status text default null)
returns table (id uuid, inicio timestamptz, status text, tipo_servico text, tutor text, profissional text,
               valor_centavos int, repasse_centavos int, pag_status text, repasse_status text, repasse_erro text)
language plpgsql stable security definer set search_path = public as $$
begin
  perform mod_exigir();
  return query
  select a.id, a.inicio, a.status, a.tipo_servico::text, t.nome, c.nome, a.valor_centavos, a.repasse_centavos,
         pg.status, pg.repasse_status, pg.repasse_erro
    from agendamentos a
    join profiles t on t.id = a.tutor_id
    join profiles c on c.id = a.cuidadora_id
    left join lateral (select * from pagamentos x where x.agendamento_id = a.id order by x.created_at desc limit 1) pg on true
   where p_status is null or a.status = p_status
   order by a.inicio desc
   limit 200;
end $$;

create or replace function public.mod_cancelar_agendamento(p_id uuid, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform mod_exigir();
  update agendamentos set status = 'cancelado' where id = p_id and status not in ('concluido','cancelado');
  if not found then raise exception 'Atendimento já concluído ou cancelado'; end if;
  -- valor pago fica retido para estorno ao tutor (feito na Woovi)
  update pagamentos set repasse_status = 'cancelado'
   where agendamento_id = p_id and repasse_status not in ('transferido','creditado');
  perform mod_registrar('cancelar_agendamento', p_id::text, p_motivo);
end $$;

-- Avaliações (as duas direções)
create or replace function public.mod_avaliacoes()
returns table (agendamento_id uuid, direcao text, autor text, avaliado text, nota smallint, comentario text, criado_em timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform mod_exigir();
  return query
  (select a.agendamento_id, 'tutor→profissional'::text, t.nome, c.nome, a.nota, a.comentario, a.created_at
     from avaliacoes a join profiles t on t.id = a.tutor_id join profiles c on c.id = a.cuidadora_id
   union all
   select b.agendamento_id, 'profissional→tutor'::text, c.nome, t.nome, b.nota, b.comentario, b.created_at
     from avaliacoes_tutor b join profiles t on t.id = b.tutor_id join profiles c on c.id = b.cuidadora_id)
  order by 7 desc limit 200;
end $$;

-- Apaga o texto de um comentário ofensivo (a nota continua valendo)
create or replace function public.mod_ocultar_comentario(p_agendamento uuid, p_direcao text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform mod_exigir();
  if p_direcao = 'tutor→profissional' then
    update avaliacoes set comentario = '(comentário removido pela moderação)' where agendamento_id = p_agendamento;
  else
    update avaliacoes_tutor set comentario = '(comentário removido pela moderação)' where agendamento_id = p_agendamento;
  end if;
  perform mod_registrar('ocultar_comentario', p_agendamento::text, p_direcao);
end $$;

-- Taxas
create or replace function public.mod_salvar_taxas(p json)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform mod_exigir();
  update taxas set
    taxa_app_centavos             = coalesce((p->>'taxa_app_centavos')::int, taxa_app_centavos),
    taxa_cliente_percent          = coalesce((p->>'taxa_cliente_percent')::numeric, taxa_cliente_percent),
    taxa_profissional_percent     = coalesce((p->>'taxa_profissional_percent')::numeric, taxa_profissional_percent),
    preco_minimo_centavos         = coalesce((p->>'preco_minimo_centavos')::int, preco_minimo_centavos),
    passeio_preco_padrao_centavos = coalesce((p->>'passeio_preco_padrao_centavos')::int, passeio_preco_padrao_centavos),
    passeio_duracao_padrao_min    = coalesce((p->>'passeio_duracao_padrao_min')::int, passeio_duracao_padrao_min),
    tarifa_woovi_centavos         = coalesce((p->>'tarifa_woovi_centavos')::int, tarifa_woovi_centavos),
    atualizado_em = now()
  where id = 1;
  perform mod_registrar('salvar_taxas', null, p::text);
end $$;

-- Histórico de ações
create or replace function public.mod_historico()
returns table (criado_em timestamptz, moderador text, acao text, alvo text, detalhe text)
language plpgsql stable security definer set search_path = public as $$
begin
  perform mod_exigir();
  return query
  select l.criado_em, p.nome, l.acao, coalesce(ap.nome, l.alvo), l.detalhe
    from mod_log l left join profiles p on p.id = l.moderador_id
    left join profiles ap on ap.id::text = l.alvo
   order by l.criado_em desc limit 200;
end $$;

do $$ declare f text; begin
  foreach f in array array['mod_painel()','mod_mapa()','mod_usuarios(text,text)','mod_suspender(uuid,int,text)',
    'mod_reativar(uuid)','mod_definir_moderador(uuid,boolean)','mod_verificacoes(text)',
    'mod_decidir_verificacao(uuid,boolean,text)','mod_definir_verificada(uuid,boolean)','mod_agendamentos(text)',
    'mod_cancelar_agendamento(uuid,text)','mod_avaliacoes()','mod_ocultar_comentario(uuid,text)',
    'mod_salvar_taxas(json)','mod_historico()'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
