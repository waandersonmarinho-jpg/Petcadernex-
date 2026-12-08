-- Suspensão também bloqueia o login (o app deixa de renovar a sessão em até 1 hora)
create or replace function public.mod_suspender(p_id uuid, p_dias int, p_motivo text)
returns void language plpgsql security definer set search_path = public, auth as $$
declare v_ate timestamptz := case when p_dias is null or p_dias <= 0 then 'infinity'::timestamptz
                                  else now() + make_interval(days => p_dias) end;
begin
  perform mod_exigir();
  if p_id = auth.uid() then raise exception 'Você não pode suspender a própria conta'; end if;
  update profiles set suspenso_ate = v_ate, suspenso_motivo = nullif(trim(p_motivo), '') where id = p_id;
  update cuidadoras set ativa = false where profile_id = p_id;
  update auth.users set banned_until = case when v_ate = 'infinity' then now() + interval '100 years' else v_ate end where id = p_id;
  perform mod_registrar('suspender', p_id::text, coalesce(p_dias::text, 'indeterminado') || ' dias · ' || coalesce(p_motivo, ''));
end $$;

create or replace function public.mod_reativar(p_id uuid)
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  perform mod_exigir();
  update profiles set suspenso_ate = null, suspenso_motivo = null where id = p_id;
  update cuidadoras set ativa = true where profile_id = p_id;
  update auth.users set banned_until = null where id = p_id and email not like 'excluido-%';
  perform mod_registrar('reativar', p_id::text, null);
end $$;
