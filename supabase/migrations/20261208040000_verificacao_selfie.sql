-- =====================================================================
-- PetCadernex — Verificação de identidade do profissional (selfie + documento)
-- As fotos ficam no bucket PRIVADO "documentos" (pasta = id do profissional).
-- Só o próprio profissional envia/vê; a equipe analisa pelo painel do Supabase.
-- Aprovar:  update verificacoes set status='aprovado', analisado_em=now() where profile_id='...';
--           (o gatilho marca a cuidadora como verificada)
-- =====================================================================

create table if not exists public.verificacoes (
  profile_id        uuid primary key references public.profiles(id) on delete cascade,
  selfie_caminho    text not null,
  documento_caminho text not null,
  tipo_documento    text not null default 'rg' check (tipo_documento in ('rg','cnh','outro')),
  status            text not null default 'pendente' check (status in ('pendente','aprovado','recusado')),
  motivo            text,          -- motivo da recusa, mostrado ao profissional
  enviado_em        timestamptz not null default now(),
  analisado_em      timestamptz
);
alter table public.verificacoes enable row level security;
create policy "verif propria leitura" on public.verificacoes for select to authenticated
  using (profile_id = auth.uid());

-- Profissional envia (ou reenvia) a verificação
create or replace function public.enviar_verificacao(p_selfie text, p_documento text, p_tipo text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if (select tipo from profiles where id = auth.uid()) <> 'cuidadora' then
    raise exception 'Apenas profissionais enviam verificação';
  end if;
  if split_part(p_selfie, '/', 1) <> auth.uid()::text or split_part(p_documento, '/', 1) <> auth.uid()::text then
    raise exception 'Arquivos inválidos';
  end if;
  insert into verificacoes (profile_id, selfie_caminho, documento_caminho, tipo_documento)
  values (auth.uid(), p_selfie, p_documento, coalesce(p_tipo, 'rg'))
  on conflict (profile_id) do update set selfie_caminho = excluded.selfie_caminho,
    documento_caminho = excluded.documento_caminho, tipo_documento = excluded.tipo_documento,
    status = 'pendente', motivo = null, enviado_em = now(), analisado_em = null
  where verificacoes.status <> 'aprovado';
end $$;
revoke execute on function public.enviar_verificacao from public, anon;
grant execute on function public.enviar_verificacao to authenticated;

-- Aprovação/recusa pela equipe reflete no perfil
create or replace function public.aplicar_verificacao()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status then
    update cuidadoras set verificada = (new.status = 'aprovado') where profile_id = new.profile_id;
  end if;
  return new;
end $$;
drop trigger if exists trg_aplicar_verificacao on public.verificacoes;
create trigger trg_aplicar_verificacao after update of status on public.verificacoes
  for each row execute function public.aplicar_verificacao();
revoke execute on function public.aplicar_verificacao() from public, anon, authenticated;

-- Bucket privado para os documentos
insert into storage.buckets (id, name, public) values ('documentos', 'documentos', false)
  on conflict (id) do nothing;
create policy "documentos envio proprio" on storage.objects for insert to authenticated
  with check (bucket_id = 'documentos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "documentos leitura propria" on storage.objects for select to authenticated
  using (bucket_id = 'documentos' and (storage.foldername(name))[1] = auth.uid()::text);
