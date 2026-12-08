-- =====================================================================
-- PetCadernex — Avaliação nos dois sentidos
-- O tutor já avalia o profissional (tabela avaliacoes / função avaliar).
-- Agora o profissional também avalia o cliente (tutor), e a nota do cliente
-- aparece para os profissionais antes de aceitarem um pedido.
-- =====================================================================

create table if not exists public.avaliacoes_tutor (
  agendamento_id  uuid primary key references public.agendamentos(id) on delete cascade,
  tutor_id        uuid not null references public.profiles(id),
  cuidadora_id    uuid not null references public.profiles(id),
  nota            smallint not null check (nota between 1 and 5),
  comentario      text,
  created_at      timestamptz not null default now()
);
create index if not exists avaliacoes_tutor_tutor on public.avaliacoes_tutor (tutor_id);
alter table public.avaliacoes_tutor enable row level security;
-- só quem avaliou lê a tabela; o tutor vê as próprias notas de forma anônima
-- pela função minhas_avaliacoes(). Escrita só pela função avaliar_tutor().
create policy "aval tutor leitura" on public.avaliacoes_tutor for select to authenticated
  using (auth.uid() = cuidadora_id);

-- Profissional avalia o cliente depois do serviço concluído
create or replace function public.avaliar_tutor(p_agendamento uuid, p_nota int, p_comentario text)
returns void language plpgsql security definer set search_path = public as $$
declare a agendamentos%rowtype;
begin
  select * into a from agendamentos where id = p_agendamento and cuidadora_id = auth.uid()
    and status = 'concluido';
  if not found then raise exception 'Só é possível avaliar serviços concluídos'; end if;
  insert into avaliacoes_tutor (agendamento_id, tutor_id, cuidadora_id, nota, comentario)
  values (a.id, a.tutor_id, a.cuidadora_id, p_nota, nullif(trim(p_comentario), ''))
  on conflict (agendamento_id) do update set nota = excluded.nota, comentario = excluded.comentario;
end $$;

-- Nota média dos clientes (para mostrar nos pedidos do app Pro)
create or replace function public.reputacao_tutores(p_ids uuid[])
returns table (tutor_id uuid, nota_media numeric, total int, servicos int)
language sql stable security definer set search_path = public as $$
  select t.id,
         coalesce((select round(avg(nota)::numeric, 1) from avaliacoes_tutor v where v.tutor_id = t.id), 0),
         (select count(*)::int from avaliacoes_tutor v where v.tutor_id = t.id),
         (select count(*)::int from agendamentos g where g.tutor_id = t.id and g.status = 'concluido')
  from unnest(p_ids) as t(id);
$$;

-- Avaliações que o profissional recebeu e as que o cliente recebeu (com nome de quem avaliou)
create or replace function public.minhas_avaliacoes()
returns table (nota smallint, comentario text, data timestamptz, autor text, tipo_servico text)
language sql stable security definer set search_path = public as $$
  select v.nota, v.comentario, v.created_at, p.nome, g.tipo_servico
  from avaliacoes v join profiles p on p.id = v.tutor_id join agendamentos g on g.id = v.agendamento_id
  where v.cuidadora_id = auth.uid()
  union all
  -- avaliações recebidas como cliente: anônimas (não mostra qual profissional deu)
  select v.nota, v.comentario, v.created_at, 'Profissional'::text, g.tipo_servico
  from avaliacoes_tutor v join agendamentos g on g.id = v.agendamento_id
  where v.tutor_id = auth.uid()
  order by 3 desc
  limit 50;
$$;

revoke execute on function public.avaliar_tutor, public.reputacao_tutores, public.minhas_avaliacoes from public, anon;
grant execute on function public.avaliar_tutor, public.reputacao_tutores, public.minhas_avaliacoes to authenticated;
