// Repasse ao profissional: separa o valor dos serviços finalizados para a subconta
// dele e saca na hora para a chave Pix (CPF). Chamado pelo app Pro ao finalizar o
// serviço e pelo botão "Receber agora" em Ganhos.
//
// Por que não fazer o split na hora do pagamento: o saque da subconta Woovi leva
// sempre o saldo inteiro. Creditando só o que já foi finalizado, o saque nunca
// leva dinheiro de serviço que ainda não terminou.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders, json, woovi } from "../_shared/woovi.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  try {
    const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
    const { data: { user } } = await admin.auth.getUser(token);
    if (!user) return json({ error: "Faça login novamente" }, 401);

    const { data: c } = await admin.from("cuidadoras").select("subconta_pix").eq("profile_id", user.id).single();
    if (!c?.subconta_pix) {
      return json({ error: "Cadastre e confirme sua chave Pix (CPF) no Perfil para receber." }, 400);
    }
    const chave = c.subconta_pix as string;

    // 1) pagamentos liberados deste profissional
    const { data: liberados } = await admin.from("pagamentos")
      .select("id, repasse_centavos, agendamento:agendamentos!inner(cuidadora_id)")
      .eq("agendamento.cuidadora_id", user.id).eq("status", "pago").eq("repasse_status", "liberado");

    // 2) credita cada um na subconta (com trava para não creditar duas vezes)
    for (const p of liberados ?? []) {
      const { data: trava } = await admin.from("pagamentos").update({ repasse_status: "processando" })
        .eq("id", p.id).eq("repasse_status", "liberado").select("id").maybeSingle();
      if (!trava) continue; // outro processo já pegou
      try {
        await woovi(`/api/v1/subaccount/${encodeURIComponent(chave)}/credit`, {
          method: "POST",
          body: JSON.stringify({ value: p.repasse_centavos, description: `PetCadernex repasse ${p.id}` }),
        });
        await admin.from("pagamentos").update({ repasse_status: "creditado", repasse_erro: null }).eq("id", p.id);
      } catch (e) {
        // sem chave de idempotência na Woovi: não repete sozinho; o admin confere o extrato
        await admin.from("pagamentos").update({ repasse_status: "erro", repasse_erro: (e as Error).message }).eq("id", p.id);
      }
    }

    // 3) saca tudo que está creditado (o saque da Woovi leva o saldo inteiro da subconta)
    const { data: creditados } = await admin.from("pagamentos")
      .select("id, repasse_centavos, agendamento:agendamentos!inner(cuidadora_id)")
      .eq("agendamento.cuidadora_id", user.id).eq("repasse_status", "creditado");
    if (!creditados?.length) return json({ ok: true, transferido: 0 });

    try {
      await woovi(`/api/v1/subaccount/${encodeURIComponent(chave)}/withdraw`, { method: "POST" });
    } catch (e) {
      const msg = (e as Error).message;
      return json({ error: /PIX_KEY_INFO_NOT_FOUND/.test(msg)
        ? "Sua chave Pix não foi encontrada. Confira se o CPF está cadastrado como chave Pix no seu banco."
        : `Saque não realizado: ${msg}. O valor continua guardado e você pode tentar de novo.` }, 400);
    }
    const total = creditados.reduce((s, p) => s + p.repasse_centavos, 0);
    await admin.from("pagamentos").update({ repasse_status: "transferido", repasse_em: new Date().toISOString() })
      .in("id", creditados.map((p) => p.id));
    return json({ ok: true, transferido: total });
  } catch (e) {
    console.error(e);
    return json({ error: (e as Error).message }, 500);
  }
});
