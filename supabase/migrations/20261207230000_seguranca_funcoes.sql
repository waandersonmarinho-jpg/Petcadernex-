-- =====================================================================
-- PetCadernex — ajustes de segurança das funções (aviso do Security Advisor)
-- 1) Ninguém sem login (anon) executa funções do app.
-- 2) Funções de gatilho não podem ser chamadas pela API.
-- 3) search_path fixo nas funções que não tinham.
-- =====================================================================

-- Por padrão o Postgres deixa qualquer um (PUBLIC) executar funções novas.
revoke execute on all functions in schema public from public, anon;
alter default privileges in schema public revoke execute on functions from public, anon;

-- Funções de gatilho: só o banco usa
revoke execute on function public.handle_new_user()       from authenticated;
revoke execute on function public.gerar_codigo_retirada() from authenticated;
revoke execute on function public.atualizar_nota()        from authenticated;
revoke execute on function public.validar_preco_minimo()  from authenticated;
revoke execute on function public.touch_updated_at()      from authenticated;

-- Funções do app e as usadas nas regras de segurança (RLS): só usuários logados
grant execute on function
  public.buscar_cuidadoras, public.cuidadoras_online_proximas, public.perfil_cuidadora,
  public.criar_agendamento, public.responder_agendamento, public.cancelar_agendamento,
  public.iniciar_visita, public.finalizar_visita, public.contato_agendamento, public.avaliar,
  public.participa_agendamento, public.participa_visita, public.cuidadora_atende_pet,
  public.dist_km
to authenticated;

-- O servidor (funções do Pix) continua com acesso total
grant execute on all functions in schema public to service_role;

-- search_path fixo
alter function public.dist_km(float8, float8, float8, float8) set search_path = public;
alter function public.touch_updated_at() set search_path = public;
