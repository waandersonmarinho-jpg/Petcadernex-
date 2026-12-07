// Cria (ou confere) a subconta Woovi do profissional com a chave Pix dele (CPF por padrão).
// Chamado pelo app Pro ao salvar a chave Pix:  supabase.functions.invoke('woovi-subconta')
// A Woovi só cria a subconta se a chave existir no Pix (DICT) — ou seja, se o CPF
// estiver cadastrado como chave Pix em algum banco.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders, json, woovi } from "../_shared/woovi.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
    const { data: { user } } = await admin.auth.getUser(token);
    if (!user) return json({ error: "Faça login novamente" }, 401);

    const { data: c } = await admin.from("cuidadoras")
      .select("profile_id, chave_pix, tipo_chave_pix, subconta_pix").eq("profile_id", user.id).single();
    if (!c) return json({ error: "Perfil profissional não encontrado" }, 404);
    if (!c.chave_pix) return json({ error: "Cadastre sua chave Pix (CPF) primeiro" }, 400);

    const chave = normalizarChave(c.chave_pix, c.tipo_chave_pix);
    if (c.subconta_pix === chave) return json({ ok: true, subconta_pix: chave });

    const { data: p } = await admin.from("profiles").select("nome").eq("id", user.id).single();
    try {
      await woovi("/api/v1/subaccount", {
        method: "POST",
        body: JSON.stringify({ name: `PetCadernex - ${p?.nome ?? user.id}`.slice(0, 60), pixKey: chave }),
      });
    } catch (e) {
      const msg = (e as Error).message;
      // se a subconta já existe com essa chave, segue normalmente
      if (!/exist|já|already/i.test(msg)) {
        await admin.from("cuidadoras").update({ subconta_erro: msg }).eq("profile_id", user.id);
        return json({ error: "A Woovi não aceitou essa chave Pix. Confira se o seu CPF está cadastrado como chave Pix no seu banco." }, 400);
      }
    }
    await admin.from("cuidadoras").update({ subconta_pix: chave, subconta_erro: null }).eq("profile_id", user.id);
    return json({ ok: true, subconta_pix: chave });
  } catch (e) {
    console.error(e);
    return json({ error: (e as Error).message }, 500);
  }
});

function normalizarChave(chave: string, tipo: string | null) {
  const k = chave.trim();
  if (tipo === "cpf" || tipo === "cnpj") return k.replace(/\D/g, "");
  if (tipo === "telefone") { const d = k.replace(/\D/g, "").replace(/^55/, ""); return `+55${d}`; }
  return k;
}
