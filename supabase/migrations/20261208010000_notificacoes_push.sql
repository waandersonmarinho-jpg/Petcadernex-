-- =====================================================================
-- PetCadernex — Notificações push (aviso no celular mesmo com o app fechado)
--
-- Como funciona:
--   1. O app pede permissão e salva a "inscrição" do aparelho em push_inscricoes.
--   2. Quando um agendamento muda de status ou chega uma mensagem, um gatilho
--      chama a função enviar-push (Edge Function) via pg_net.
--   3. A função descobre quem deve ser avisado e manda a notificação.
--
-- As chaves VAPID e o segredo interno ficam em config_privada, inseridos
-- direto no banco (NUNCA no GitHub):
--   insert into config_privada values ('vapid', '{"publicKey":{...},"privateKey":{...}}');
--   insert into config_privada values ('push_segredo', '"um-texto-aleatorio"');
-- =====================================================================

create extension if not exists pg_net with schema extensions;

-- Configuração privada: sem políticas RLS = ninguém lê pela API, só o servidor
create table if not exists public.config_privada (
  chave text primary key,
  valor jsonb not null
);
alter table public.config_privada enable row level security;
revoke all on public.config_privada from anon, authenticated;

-- Inscrições de push (um registro por aparelho/navegador)
create table if not exists public.push_inscricoes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  app         text not null check (app in ('tutor','pro')),
  user_agent  text,
  created_at  timestamptz not null default now()
);
create index if not exists push_inscricoes_user on public.push_inscricoes (user_id);
alter table public.push_inscricoes enable row level security;
create policy "push proprias leitura" on public.push_inscricoes for select to authenticated
  using (user_id = auth.uid());
create policy "push proprias apagar" on public.push_inscricoes for delete to authenticated
  using (user_id = auth.uid());

-- Registra (ou passa para o usuário atual) a inscrição deste aparelho
create or replace function public.registrar_push(
  p_endpoint text, p_p256dh text, p_auth text, p_app text, p_user_agent text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Faça login'; end if;
  insert into push_inscricoes (user_id, endpoint, p256dh, auth, app, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, p_app, p_user_agent)
  on conflict (endpoint) do update
    set user_id = auth.uid(), p256dh = excluded.p256dh, auth = excluded.auth,
        app = excluded.app, user_agent = excluded.user_agent, created_at = now();
end $$;
revoke execute on function public.registrar_push from public, anon;
grant execute on function public.registrar_push to authenticated;

-- Chama a Edge Function enviar-push (assíncrono, não atrasa o app)
create or replace function public.disparar_push()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare v_segredo text := (select valor #>> '{}' from config_privada where chave = 'push_segredo');
begin
  if v_segredo is null then return new; end if;  -- push ainda não configurado
  -- (if aninhado: em mensagens não existe a coluna status)
  if tg_table_name = 'agendamentos' and tg_op = 'UPDATE' then
    if new.status is not distinct from old.status then return new; end if;
  end if;
  perform net.http_post(
    url := 'https://emagurqtdnjomofmcxtg.supabase.co/functions/v1/enviar-push',
    body := jsonb_build_object('tabela', tg_table_name, 'id', new.id),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-segredo', v_segredo)
  );
  return new;
exception when others then
  return new;  -- nunca impede o app de salvar por causa de notificação
end $$;
revoke execute on function public.disparar_push() from public, anon, authenticated;

drop trigger if exists trg_push_agendamento on public.agendamentos;
create trigger trg_push_agendamento after insert or update of status on public.agendamentos
  for each row execute function public.disparar_push();

drop trigger if exists trg_push_mensagem on public.mensagens;
create trigger trg_push_mensagem after insert on public.mensagens
  for each row execute function public.disparar_push();
