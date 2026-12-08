-- =====================================================================
-- PetCadernex — Blindagem de segurança, suporte, registro de erros e backup
-- =====================================================================

-- ---------- 1. Permissões mínimas ----------
-- Visitante sem login (anon) não toca em nenhuma tabela: o app só usa o login.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke execute on functions from anon, public;
-- Usuário logado nunca pode esvaziar tabela nem criar gatilho/referência
revoke truncate, references, trigger on all tables in schema public from authenticated;
-- Tabelas internas: nenhum acesso direto pela API (só pelas funções)
revoke all on public.moderadores, public.mod_log, public.config_privada from authenticated;
-- Função interna do Supabase não deve ser chamada pela API
do $$ begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;
-- search_path fixo
alter function public.bloquear_excluido() set search_path = public;

-- ---------- 2. Registro de eventos de segurança ----------
create table if not exists public.seguranca_eventos (
  id         bigint generated always as identity primary key,
  user_id    uuid,
  tipo       text not null,
  detalhe    text,
  criado_em  timestamptz not null default now()
);
alter table public.seguranca_eventos enable row level security;
revoke all on public.seguranca_eventos from anon, authenticated;

-- ---------- 3. Limite de uso (anti-spam / anti-robô) ----------
create table if not exists public.limites_uso (
  user_id       uuid not null,
  acao          text not null,
  janela_inicio timestamptz not null default now(),
  contagem      int not null default 0,
  primary key (user_id, acao)
);
alter table public.limites_uso enable row level security;
revoke all on public.limites_uso from anon, authenticated;

create or replace function public.checar_limite(p_acao text, p_max int, p_janela_seg int)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_cont int;
begin
  if v_uid is null then return; end if;              -- servidor / tarefas internas
  insert into limites_uso as l (user_id, acao, janela_inicio, contagem) values (v_uid, p_acao, now(), 1)
  on conflict (user_id, acao) do update set
    contagem      = case when l.janela_inicio < now() - make_interval(secs => p_janela_seg) then 1 else l.contagem + 1 end,
    janela_inicio = case when l.janela_inicio < now() - make_interval(secs => p_janela_seg) then now() else l.janela_inicio end
  returning contagem into v_cont;
  if v_cont > p_max then
    if v_cont = p_max + 1 then
      insert into seguranca_eventos (user_id, tipo, detalhe) values (v_uid, 'limite_excedido', p_acao);
    end if;
    raise exception 'Muitas ações seguidas. Aguarde alguns minutos e tente de novo.';
  end if;
end $$;
revoke execute on function public.checar_limite from public, anon, authenticated;

create or replace function public.limitar_insercao()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform checar_limite(tg_table_name, tg_argv[0]::int, tg_argv[1]::int);
  return new;
end $$;
revoke execute on function public.limitar_insercao() from public, anon, authenticated;

drop trigger if exists trg_limite_mensagens on public.mensagens;
create trigger trg_limite_mensagens before insert on public.mensagens for each row execute function public.limitar_insercao('40', '60');      -- 40 por minuto
drop trigger if exists trg_limite_agendamentos on public.agendamentos;
create trigger trg_limite_agendamentos before insert on public.agendamentos for each row execute function public.limitar_insercao('20', '3600'); -- 20 por hora
drop trigger if exists trg_limite_pets on public.pets;
create trigger trg_limite_pets before insert on public.pets for each row execute function public.limitar_insercao('20', '3600');
drop trigger if exists trg_limite_midias on public.midias;
create trigger trg_limite_midias before insert on public.midias for each row execute function public.limitar_insercao('120', '3600');

-- ---------- 4. Suporte ----------
create table if not exists public.suporte_chamados (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles(id) on delete cascade,
  app           text not null check (app in ('tutor','pro')),
  categoria     text not null default 'duvida' check (categoria in ('duvida','erro','pagamento','denuncia','sugestao','outro')),
  assunto       text not null check (char_length(assunto) between 3 and 120),
  mensagem      text not null check (char_length(mensagem) between 5 and 4000),
  dispositivo   text check (char_length(dispositivo) <= 300),
  agendamento_id uuid references public.agendamentos(id) on delete set null,
  status        text not null default 'aberto' check (status in ('aberto','respondido','fechado')),
  resposta      text,
  respondido_por uuid references public.profiles(id) on delete set null,
  respondido_em timestamptz,
  criado_em     timestamptz not null default now()
);
alter table public.suporte_chamados enable row level security;
revoke all on public.suporte_chamados from anon, authenticated;
grant select on public.suporte_chamados to authenticated;
create policy "chamados proprios" on public.suporte_chamados for select to authenticated using (user_id = auth.uid());

create or replace function public.abrir_chamado(p_app text, p_categoria text, p_assunto text, p_mensagem text,
                                                p_dispositivo text, p_agendamento uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Faça login'; end if;
  perform checar_limite('suporte', 8, 3600);
  if p_agendamento is not null and not exists(select 1 from agendamentos a where a.id = p_agendamento
       and auth.uid() in (a.tutor_id, a.cuidadora_id)) then
    p_agendamento := null;
  end if;
  insert into suporte_chamados (user_id, app, categoria, assunto, mensagem, dispositivo, agendamento_id)
  values (auth.uid(), p_app, p_categoria, trim(p_assunto), trim(p_mensagem), left(p_dispositivo, 300), p_agendamento)
  returning id into v_id;
  return v_id;
end $$;

-- ---------- 5. Erros do aplicativo (capturados automaticamente) ----------
create table if not exists public.erros_app (
  id         bigint generated always as identity primary key,
  user_id    uuid,
  app        text,
  mensagem   text not null,
  pilha      text,
  url        text,
  navegador  text,
  versao     text,
  criado_em  timestamptz not null default now()
);
alter table public.erros_app enable row level security;
revoke all on public.erros_app from anon, authenticated;
create index if not exists erros_app_data on public.erros_app (criado_em desc);

create or replace function public.registrar_erro(p_app text, p_mensagem text, p_pilha text, p_url text, p_navegador text, p_versao text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform checar_limite('erro_app', 30, 3600);
  insert into erros_app (user_id, app, mensagem, pilha, url, navegador, versao)
  values (auth.uid(), left(p_app, 10), left(coalesce(p_mensagem, '?'), 500), left(p_pilha, 3000),
          left(regexp_replace(p_url, '[?#].*$', ''), 300), left(p_navegador, 300), left(p_versao, 40));
exception when others then null;   -- registrar erro nunca pode quebrar o app
end $$;

-- ---------- 6. Funções do moderador: suporte, erros, segurança ----------
create or replace function public.mod_chamados(p_status text default 'aberto')
returns table (id uuid, nome text, email text, app text, categoria text, assunto text, mensagem text, dispositivo text,
               agendamento_id uuid, status text, resposta text, criado_em timestamptz, respondido_em timestamptz)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  perform mod_exigir();
  return query
  select c.id, p.nome, u.email::text, c.app, c.categoria, c.assunto, c.mensagem, c.dispositivo, c.agendamento_id,
         c.status, c.resposta, c.criado_em, c.respondido_em
    from suporte_chamados c join profiles p on p.id = c.user_id join auth.users u on u.id = c.user_id
   where p_status is null or c.status = p_status
   order by c.criado_em desc limit 200;
end $$;

create or replace function public.mod_responder_chamado(p_id uuid, p_resposta text, p_fechar boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform mod_exigir();
  update suporte_chamados set resposta = nullif(trim(p_resposta), ''), respondido_por = auth.uid(), respondido_em = now(),
         status = case when p_fechar then 'fechado' else 'respondido' end
   where id = p_id;
  perform mod_registrar('responder_chamado', p_id::text, left(p_resposta, 200));
end $$;

create or replace function public.mod_erros()
returns table (mensagem text, app text, vezes bigint, usuarios bigint, ultimo timestamptz, exemplo_pilha text, exemplo_url text, navegador text)
language plpgsql stable security definer set search_path = public as $$
begin
  perform mod_exigir();
  return query
  select e.mensagem, e.app, count(*), count(distinct e.user_id), max(e.criado_em),
         (array_agg(e.pilha order by e.criado_em desc))[1], (array_agg(e.url order by e.criado_em desc))[1],
         (array_agg(e.navegador order by e.criado_em desc))[1]
    from erros_app e where e.criado_em > now() - interval '30 days'
   group by e.mensagem, e.app order by max(e.criado_em) desc limit 100;
end $$;

create or replace function public.mod_seguranca()
returns table (criado_em timestamptz, nome text, tipo text, detalhe text)
language plpgsql stable security definer set search_path = public as $$
begin
  perform mod_exigir();
  return query
  select s.criado_em, p.nome, s.tipo, s.detalhe from seguranca_eventos s left join profiles p on p.id = s.user_id
   order by s.criado_em desc limit 200;
end $$;

-- código de retirada errado vira evento de segurança
create or replace function public.registrar_tentativa_codigo()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.tentativas > coalesce(old.tentativas, 0) then
    insert into seguranca_eventos (user_id, tipo, detalhe)
    values (auth.uid(), 'codigo_retirada_errado', 'agendamento ' || new.agendamento_id || ' · tentativa ' || new.tentativas);
  end if;
  return new;
end $$;
revoke execute on function public.registrar_tentativa_codigo() from public, anon, authenticated;
drop trigger if exists trg_tentativa_codigo on public.codigos_retirada;
create trigger trg_tentativa_codigo after update of tentativas on public.codigos_retirada
  for each row execute function public.registrar_tentativa_codigo();

-- ---------- 7. Backup ----------
insert into storage.buckets (id, name, public) values ('backups', 'backups', false) on conflict (id) do nothing;
-- sem políticas no bucket: só o servidor (função backup) lê e grava

create table if not exists public.backups (
  id          bigint generated always as identity primary key,
  pasta       text not null,
  origem      text not null,                -- 'automatico' ou 'moderador'
  clientes    int, profissionais int, pets int, agendamentos int,
  tamanho_kb  int,
  criado_em   timestamptz not null default now()
);
alter table public.backups enable row level security;
revoke all on public.backups from anon, authenticated;

create or replace function public.mod_backups()
returns table (id bigint, pasta text, origem text, clientes int, profissionais int, pets int, agendamentos int, tamanho_kb int, criado_em timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform mod_exigir();
  return query select b.id, b.pasta, b.origem, b.clientes, b.profissionais, b.pets, b.agendamentos, b.tamanho_kb, b.criado_em
                 from backups b order by b.criado_em desc limit 60;
end $$;

-- segredo interno da tarefa automática de backup
insert into public.config_privada (chave, valor)
values ('backup_segredo', to_jsonb(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')))
on conflict (chave) do nothing;

-- permissões das funções novas
do $$ declare f text; begin
  foreach f in array array['abrir_chamado(text,text,text,text,text,uuid)','registrar_erro(text,text,text,text,text,text)',
    'mod_chamados(text)','mod_responder_chamado(uuid,text,boolean)','mod_erros()','mod_seguranca()','mod_backups()'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
