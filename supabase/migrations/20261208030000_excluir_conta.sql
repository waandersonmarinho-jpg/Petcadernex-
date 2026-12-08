-- =====================================================================
-- PetCadernex — Exclusão de conta (LGPD)
-- A conta é anonimizada: dados pessoais, fotos, pets, serviços e chaves Pix
-- são apagados. Ficam só os registros financeiros dos atendimentos
-- (valores e datas), sem nome, exigidos por lei e para a contabilidade.
-- O login é bloqueado e o e-mail é liberado pela função excluir-conta.
-- =====================================================================

alter table public.profiles add column if not exists excluido_em timestamptz;

-- O que impede excluir agora (vazio = pode excluir).
-- Usuário só consulta a própria conta; o servidor (sem auth.uid) consulta qualquer uma.
create or replace function public.pendencias_exclusao(p_id uuid)
returns text[] language sql stable security definer set search_path = public as $$
  select case when p_id is distinct from coalesce(auth.uid(), p_id) then array['Sem permissão']
  else array_remove(array[
    case when exists(select 1 from agendamentos where p_id in (tutor_id, cuidadora_id)
                     and status in ('pendente','aceito','pago','em_andamento','disputa'))
         then 'Você tem atendimentos em aberto. Finalize ou cancele antes de excluir.' end,
    case when exists(select 1 from pagamentos pg join agendamentos a on a.id = pg.agendamento_id
                     where a.cuidadora_id = p_id
                       and pg.repasse_status in ('liberado','processando','creditado','erro'))
         then 'Você tem valores a receber. Use “Receber agora” em Ganhos antes de excluir.' end
  ], null) end;
$$;
revoke execute on function public.pendencias_exclusao from public, anon;
grant execute on function public.pendencias_exclusao to authenticated;

-- Anonimiza a conta. Só o servidor (service_role) executa.
create or replace function public.anonimizar_conta(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update profiles set nome = 'Conta excluída', foto_url = null, excluido_em = now() where id = p_id;
  update dados_privados set telefone = null, cpf = null, cep = null, logradouro = null, numero = null,
         complemento = null, bairro = null, cidade = null, uf = null, lat = null, lng = null, updated_at = now()
   where id = p_id;
  -- profissional
  update cuidadoras set ativa = false, verificada = false, bio = '', chave_pix = null, tipo_chave_pix = null,
         cnpj = null, razao_social = null, subconta_pix = null, subconta_erro = null
   where profile_id = p_id;
  update servicos set ativo = false where cuidadora_id = p_id;
  delete from disponibilidade where cuidadora_id = p_id;
  delete from bloqueios where cuidadora_id = p_id;
  delete from cuidadoras_online where cuidadora_id = p_id;
  -- tutor
  delete from pets where tutor_id = p_id;   -- pet_saude sai junto (cascade)
  -- os dois
  delete from push_inscricoes where user_id = p_id;
  update mensagens set texto = '(mensagem apagada)', midia_caminho = null where remetente_id = p_id;
end $$;
revoke execute on function public.anonimizar_conta from public, anon, authenticated;
grant execute on function public.anonimizar_conta to service_role;

-- Contas excluídas não aparecem em buscas nem no mapa
create or replace function public.bloquear_excluido()
returns trigger language plpgsql as $$
begin
  if new.ativa and exists(select 1 from profiles where id = new.profile_id and excluido_em is not null) then
    new.ativa := false;
  end if;
  return new;
end $$;
drop trigger if exists trg_bloquear_excluido on public.cuidadoras;
create trigger trg_bloquear_excluido before update on public.cuidadoras
  for each row execute function public.bloquear_excluido();
revoke execute on function public.bloquear_excluido() from public, anon, authenticated;
