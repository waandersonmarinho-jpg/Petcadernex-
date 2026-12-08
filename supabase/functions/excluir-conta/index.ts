// Exclui a conta do usuário logado (tutor ou profissional), conforme a LGPD.
// Chamada pelos apps em Configurações → Excluir conta, com { confirmacao: "EXCLUIR" }.
// Moderador pode excluir outra conta enviando também { usuario_id }.
// 1) Confere pendências (atendimentos em aberto, valores a receber)
// 2) Apaga fotos de perfil/pets e anonimiza os dados (anonimizar_conta)
// 3) Bloqueia o login e libera o e-mail para um novo cadastro
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
    const { data: { user } } = await admin.auth.getUser(token);
    if (!user) return json({ error: "Faça login novamente" }, 401);

    const { confirmacao, usuario_id } = await req.json().catch(() => ({}));
    if (confirmacao !== "EXCLUIR") return json({ error: "Digite EXCLUIR para confirmar" }, 400);

    // quem será excluído: a própria conta, ou outra (só moderador ativo)
    let alvoId = user.id;
    const porModerador = typeof usuario_id === "string" && usuario_id !== user.id;
    if (porModerador) {
      if (!/^[0-9a-f-]{36}$/i.test(usuario_id)) return json({ error: "Conta inválida" }, 400);
      const { data: mod } = await admin.from("moderadores").select("ativo").eq("profile_id", user.id).maybeSingle();
      if (!mod?.ativo) return json({ error: "Só moderadores podem excluir outras contas" }, 403);
      alvoId = usuario_id;
    }

    const { data: pend } = await admin.rpc("pendencias_exclusao", { p_id: alvoId });
    if (pend?.length) return json({ error: pend.join(" "), pendencias: pend }, 400);

    // fotos de perfil e dos pets (pasta do usuário no bucket "publico")
    for (const bucket of ["publico", "documentos"]) {
      const { data: arquivos } = await admin.storage.from(bucket).list(alvoId, { limit: 1000 });
      if (arquivos?.length) await admin.storage.from(bucket).remove(arquivos.map((a) => `${alvoId}/${a.name}`));
    }

    const { error: e1 } = await admin.rpc("anonimizar_conta", { p_id: alvoId });
    if (e1) throw e1;

    // bloqueia o login e libera o e-mail
    const { error: e2 } = await admin.auth.admin.updateUserById(alvoId, {
      email: `excluido-${alvoId}@excluido.petcadernex.invalid`,
      email_confirm: true,
      user_metadata: {},
      ban_duration: "876000h",
    });
    if (e2) throw e2;
    if (porModerador) {
      await admin.from("mod_log").insert({ moderador_id: user.id, acao: "excluir_conta", alvo: alvoId, detalhe: null });
    } else {
      await admin.auth.admin.signOut(token).catch(() => {});
    }

    return json({ ok: true });
  } catch (e) {
    console.error(e);
    return json({ error: (e as Error).message }, 500);
  }
});
