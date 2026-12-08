// Envia as notificações push do PetCadernex.
// Chamada pelo banco (gatilhos em agendamentos e mensagens, via pg_net) com
// { tabela, id } e o cabeçalho x-push-segredo. Publicar SEM verificação de JWT.
// A função relê os dados no banco e decide sozinha quem avisar e o que dizer.
import { createClient } from "npm:@supabase/supabase-js@2";
import * as webpush from "jsr:@negrel/webpush@0.5.0";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const TIPOS: Record<string, string> = {
  visita: "Visita em casa", passeio: "Passeio", hospedagem: "Hospedagem", creche: "Creche",
};
const reais = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const quando = (iso: string) => new Date(iso).toLocaleString("pt-BR", {
  timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
});

type Aviso = { para: string; app: "tutor" | "pro"; title: string; body: string; url: string; tag: string };

let servidor: webpush.ApplicationServer | null = null;
let segredoCache: string | null = null;

async function config() {
  const { data } = await admin.from("config_privada").select("chave, valor");
  const c = Object.fromEntries((data ?? []).map((r: any) => [r.chave, r.valor]));
  segredoCache = c.push_segredo ?? null;
  if (!servidor && c.vapid) {
    const chaves = await webpush.importVapidKeys(c.vapid, { extractable: false });
    servidor = await webpush.ApplicationServer.new({
      contactInformation: c.push_contato ?? "mailto:contato@petcadernex.com.br",
      vapidKeys: chaves,
    });
  }
}

async function avisosAgendamento(id: string): Promise<Aviso[]> {
  const { data: a } = await admin.from("agendamentos")
    .select("id, status, tipo_servico, inicio, repasse_centavos, valor_centavos, tutor_id, cuidadora_id, tutor:profiles!agendamentos_tutor_id_fkey(nome), cuidadora:profiles!agendamentos_cuidadora_id_fkey(nome)")
    .eq("id", id).single();
  if (!a) return [];
  const tipo = TIPOS[a.tipo_servico] ?? "Serviço";
  const tutor = (a as any).tutor?.nome?.split(" ")[0] ?? "O tutor";
  const prof = (a as any).cuidadora?.nome?.split(" ")[0] ?? "O profissional";
  const pro = (title: string, body: string, url = `/atendimento/${a.id}`): Aviso =>
    ({ para: a.cuidadora_id, app: "pro", title, body, url, tag: `ag-${a.id}` });
  const cli = (title: string, body: string, url = `/agendamentos/${a.id}`): Aviso =>
    ({ para: a.tutor_id, app: "tutor", title, body, url, tag: `ag-${a.id}` });

  switch (a.status) {
    case "pendente": return [pro("🐾 Novo pedido!", `${tipo} com ${tutor} · ${quando(a.inicio)} · você recebe ${reais(a.repasse_centavos)}`, "/")];
    case "aceito": return [cli("✅ Pedido aceito!", `${prof} aceitou o ${tipo.toLowerCase()}. Pague o Pix de ${reais(a.valor_centavos)} para confirmar.`)];
    case "recusado": return [cli("Pedido recusado", `${prof} não pode atender. Procure outro profissional.`, "/buscar")];
    case "pago": return [
      pro("💰 Pix confirmado!", `${tipo} com ${tutor} em ${quando(a.inicio)}. Peça o código de retirada na hora de buscar o cão.`),
      cli("💰 Pagamento confirmado", `Seu código de retirada já está no app. Mostre a ${prof} na hora da entrega.`),
    ];
    case "em_andamento": return [cli("🐕 Começou!", `${prof} está com seu cão. Acompanhe ao vivo no mapa.`)];
    case "concluido": return [cli("🏁 Serviço finalizado", `Veja o diário com fotos e avalie ${prof}.`)];
    case "cancelado": return [
      pro("Atendimento cancelado", `${tipo} de ${quando(a.inicio)} foi cancelado.`),
      cli("Agendamento cancelado", `${tipo} de ${quando(a.inicio)} foi cancelado.`),
    ];
    default: return [];
  }
}

async function avisosMensagem(id: string): Promise<Aviso[]> {
  const { data: m } = await admin.from("mensagens")
    .select("id, texto, midia_caminho, remetente_id, agendamento:agendamentos(id, tutor_id, cuidadora_id), remetente:profiles!mensagens_remetente_id_fkey(nome)")
    .eq("id", id).single();
  const a = (m as any)?.agendamento;
  if (!m || !a) return [];
  const nome = (m as any).remetente?.nome?.split(" ")[0] ?? "Alguém";
  const texto = m.texto ? (m.texto.length > 120 ? m.texto.slice(0, 117) + "..." : m.texto) : "📷 Foto";
  const paraTutor = m.remetente_id !== a.tutor_id;
  return [{
    para: paraTutor ? a.tutor_id : a.cuidadora_id,
    app: paraTutor ? "tutor" : "pro",
    title: `💬 ${nome}`, body: texto,
    url: paraTutor ? `/agendamentos/${a.id}` : `/atendimento/${a.id}`,
    tag: `chat-${a.id}`,
  }];
}

async function enviar(aviso: Aviso) {
  const { data: inscricoes } = await admin.from("push_inscricoes")
    .select("id, endpoint, p256dh, auth").eq("user_id", aviso.para).eq("app", aviso.app);
  let enviados = 0;
  for (const i of inscricoes ?? []) {
    try {
      const s = servidor!.subscribe({ endpoint: i.endpoint, keys: { p256dh: i.p256dh, auth: i.auth } });
      await s.pushTextMessage(
        JSON.stringify({ title: aviso.title, body: aviso.body, url: aviso.url, tag: aviso.tag }),
        { urgency: webpush.Urgency.High, ttl: 60 * 60 * 6 },
      );
      enviados++;
    } catch (e) {
      const status = (e as any)?.response?.status;
      // aparelho desinscrito / expirado: remove a inscrição
      if (status === 404 || status === 410) await admin.from("push_inscricoes").delete().eq("id", i.id);
      else console.error("push falhou", status, (e as Error).message);
    }
  }
  return enviados;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("ok");
  try {
    await config();
    if (!segredoCache || req.headers.get("x-push-segredo") !== segredoCache) {
      return new Response(JSON.stringify({ error: "não autorizado" }), { status: 401 });
    }
    if (!servidor) return new Response(JSON.stringify({ error: "VAPID não configurado" }), { status: 500 });

    const { tabela, id } = await req.json();
    const avisos = tabela === "agendamentos" ? await avisosAgendamento(id)
      : tabela === "mensagens" ? await avisosMensagem(id) : [];
    let total = 0;
    for (const a of avisos) total += await enviar(a);
    return new Response(JSON.stringify({ ok: true, avisos: avisos.length, enviados: total }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: (e as Error).message }), { status: 500 });
  }
});
