// Exclui a conta do usuário logado (tutor ou profissional), conforme a LGPD.
// Chamada pelos apps em Configurações → Excluir conta, com { confirmacao: "EXCLUIR" }.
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

    const { confirmacao } = await req.json().catch(() => ({}));
    if (confirmacao !== "EXCLUIR") return json({ error: "Digite EXCLUIR para confirmar" }, 400);

    const { data: pend } = await admin.rpc("pendencias_exclusao", { p_id: user.id });
    if (pend?.length) return json({ error: pend.join(" "), pendencias: pend }, 400);

    // fotos de perfil e dos pets (pasta do usuário no bucket "publico")
    const { data: arquivos } = await admin.storage.from("publico").list(user.id, { limit: 1000 });
    if (arquivos?.length) {
      await admin.storage.from("publico").remove(arquivos.map((a) => `${user.id}/${a.name}`));
    }

    const { error: e1 } = await admin.rpc("anonimizar_conta", { p_id: user.id });
    if (e1) throw e1;

    // bloqueia o login e libera o e-mail
    const { error: e2 } = await admin.auth.admin.updateUserById(user.id, {
      email: `excluido-${user.id}@excluido.petcadernex.invalid`,
      email_confirm: true,
      user_metadata: {},
      ban_duration: "876000h",
    });
    if (e2) throw e2;
    await admin.auth.admin.signOut(token).catch(() => {});

    return json({ ok: true });
  } catch (e) {
    console.error(e);
    return json({ error: (e as Error).message }, 500);
  }
});
