-- =====================================================================
-- PetCadernex — Aceite das Regras e Termos de Uso (prova do aceite)
-- Guarda quem aceitou, qual versão e quando. Nova versão = pedir aceite de novo.
-- =====================================================================
create table if not exists public.termos_aceitos (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  app        text not null check (app in ('tutor','pro')),
  versao     text not null,
  aceito_em  timestamptz not null default now(),
  primary key (profile_id, app, versao)
);
alter table public.termos_aceitos enable row level security;
create policy "termos proprios leitura" on public.termos_aceitos for select to authenticated
  using (profile_id = auth.uid());

create or replace function public.aceitar_termos(p_app text, p_versao text)
returns void language sql security definer set search_path = public as $$
  insert into termos_aceitos (profile_id, app, versao) values (auth.uid(), p_app, p_versao)
  on conflict do nothing;
$$;
revoke execute on function public.aceitar_termos from public, anon;
grant execute on function public.aceitar_termos to authenticated;
grant select on public.termos_aceitos to authenticated;
