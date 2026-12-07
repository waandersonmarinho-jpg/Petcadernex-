// Gera a cobrança Pix (QR Code + copia e cola) para um agendamento aceito.
// Chamado pelo app do tutor:  supabase.functions.invoke('woovi-cobranca', { body: { agendamento_id } })
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders, json, woovi } from "../_shared/woovi.ts";

const EXPIRA_SEG = 60 * 60; // QR Code vale 1 hora

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    // Identifica o usuário pelo token enviado pelo app
    const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
    const { data: { user }, error: authErr } = await admin.auth.getUser(token);
    if (authErr || !user) return json({ error: "Faça login novamente" }, 401);

    const { agendamento_id } = await req.json();
    if (!agendamento_id) return json({ error: "agendamento_id obrigatório" }, 400);

    const { data: ag } = await admin.from("agendamentos")
      .select("id, tutor_id, cuidadora_id, status, valor_centavos, repasse_centavos, tipo_servico, inicio")
      .eq("id", agendamento_id).single();
    if (!ag || ag.tutor_id !== user.id) return json({ error: "Agendamento não encontrado" }, 404);
    if (ag.status !== "aceito") {
      return json({ error: ag.status === "pago" ? "Este agendamento já foi pago" : "A cuidadora ainda não aceitou o pedido" }, 400);
    }

    // Reaproveita um QR Code ainda válido
    const { data: existente } = await admin.from("pagamentos")
      .select("*").eq("agendamento_id", ag.id).eq("status", "aguardando")
      .gt("expira_em", new Date(Date.now() + 2 * 60_000).toISOString())
      .order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (existente) return json({ pagamento: existente });

    const [{ data: perfil }, { data: priv }, { data: taxas }] = await Promise.all([
      admin.from("profiles").select("nome").eq("id", user.id).single(),
      admin.from("dados_privados").select("cpf, telefone").eq("id", user.id).single(),
      admin.from("taxas").select("tarifa_woovi_centavos").eq("id", 1).single(),
    ]);

    // Valores já calculados no banco (tabela "taxas"):
    // valor = serviço + taxa do cliente + taxa do app; repasse = serviço - taxa da profissional
    const valor = ag.valor_centavos;
    const repasse = ag.repasse_centavos;
    const correlationID = `pc-${ag.id}-${Date.now()}`;

    const customer: Record<string, string> = { name: perfil?.nome || "Tutor PetCadernex" };
    if (user.email) customer.email = user.email;
    if (priv?.cpf) customer.taxID = priv.cpf.replace(/\D/g, "");
    if (priv?.telefone) customer.phone = "55" + priv.telefone.replace(/\D/g, "").replace(/^55/, "");

    const resp = await woovi("/api/v1/charge", {
      method: "POST",
      body: JSON.stringify({
        correlationID,
        value: valor,
        comment: `PetCadernex - ${ag.tipo_servico}`,
        expiresIn: EXPIRA_SEG,
        customer,
        additionalInfo: [{ key: "Agendamento", value: ag.id }],
      }),
    });
    const charge = resp.charge ?? resp;

    const { data: pagamento, error } = await admin.from("pagamentos").insert({
      agendamento_id: ag.id,
      correlation_id: correlationID,
      woovi_charge_id: charge.globalID ?? charge.identifier ?? null,
      valor_centavos: valor,
      comissao_centavos: valor - repasse,
      repasse_centavos: repasse,
      tarifa_woovi_centavos: taxas?.tarifa_woovi_centavos ?? 150,
      br_code: charge.brCode,
      qr_code_image: charge.qrCodeImage,
      payment_link: charge.paymentLinkUrl,
      expira_em: charge.expiresDate ?? new Date(Date.now() + EXPIRA_SEG * 1000).toISOString(),
    }).select().single();
    if (error) throw error;

    return json({ pagamento });
  } catch (e) {
    console.error(e);
    return json({ error: (e as Error).message ?? "Erro ao gerar Pix" }, 500);
  }
});
