// Recebe os avisos da Woovi (Pix pago / expirado).
// Publique SEM verificação de JWT:  supabase functions deploy woovi-webhook --no-verify-jwt
// Cadastre a URL no painel da Woovi (API/Plugins > Webhooks) para os eventos:
//   OPENPIX:CHARGE_COMPLETED e OPENPIX:CHARGE_EXPIRED
//
// Segurança: o conteúdo do aviso NUNCA é usado sozinho. Antes de marcar como pago,
// a função consulta a cobrança direto na API da Woovi (com o seu AppID) e só confirma
// se lá o status for COMPLETED e o valor bater. Opcionalmente, também exige um token
// secreto na URL (?token=...) definido em WOOVI_WEBHOOK_TOKEN.
import { createClient } from "npm:@supabase/supabase-js@2";
import { json, woovi } from "../_shared/woovi.ts";

const TOKEN = Deno.env.get("WOOVI_WEBHOOK_TOKEN") ?? "";

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: true });

  if (TOKEN && new URL(req.url).searchParams.get("token") !== TOKEN) {
    return json({ error: "não autorizado" }, 401);
  }

  let body: any = {};
  try { body = await req.json(); } catch { return json({ ok: true }); }

  // A Woovi envia um teste ao cadastrar o webhook
  if (body?.evento === "teste_webhook" || !body?.charge) return json({ ok: true });

  const evento: string = body.event ?? "";
  const correlationID: string | undefined = body.charge?.correlationID;
  if (!correlationID?.startsWith("pc-")) return json({ ok: true });

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const { data: pag } = await admin.from("pagamentos")
    .select("id, agendamento_id, valor_centavos, status")
    .eq("correlation_id", correlationID).maybeSingle();
  if (!pag) return json({ ok: true, info: "pagamento não encontrado" });
  if (pag.status === "pago") return json({ ok: true, info: "já processado" });

  try {
    // Confirma na fonte (API da Woovi)
    const resp = await woovi(`/api/v1/charge/${encodeURIComponent(correlationID)}`);
    const charge = resp.charge ?? resp;

    if (charge.status === "COMPLETED" && Number(charge.value) === pag.valor_centavos) {
      await admin.from("pagamentos").update({
        status: "pago",
        pago_em: charge.paidAt ?? new Date().toISOString(),
      }).eq("id", pag.id);

      // Muda o agendamento para "pago" -> gatilho no banco gera o código de retirada
      await admin.from("agendamentos").update({ status: "pago" })
        .eq("id", pag.agendamento_id).eq("status", "aceito");

      // Registra no chat para as duas partes verem
      const { data: ag } = await admin.from("agendamentos")
        .select("tutor_id").eq("id", pag.agendamento_id).single();
      if (ag) {
        await admin.from("mensagens").insert({
          agendamento_id: pag.agendamento_id,
          remetente_id: ag.tutor_id,
          texto: "✅ Pagamento Pix confirmado. O código de retirada já está disponível no app do tutor.",
        });
      }
    } else if (charge.status === "EXPIRED" || evento === "OPENPIX:CHARGE_EXPIRED") {
      await admin.from("pagamentos").update({ status: "expirado" })
        .eq("id", pag.id).eq("status", "aguardando");
    }
    return json({ ok: true });
  } catch (e) {
    console.error(e);
    // 500 faz a Woovi tentar de novo mais tarde
    return json({ error: (e as Error).message }, 500);
  }
});
