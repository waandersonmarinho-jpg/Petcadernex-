// Backup dos dados de clientes (tutores) e profissionais (dog walkers / pet sitters).
// - Automático: todo dia às 3h (pg_cron chama com o cabeçalho x-backup-segredo)
// - Manual: moderador no painel ({ acao: "criar" }) e download ({ acao: "baixar", caminho })
// Arquivos vão para o bucket PRIVADO "backups"; ficam 30 dias (LGPD: só o necessário).
// Publicar SEM verificação de JWT (a função faz a própria autenticação).
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-backup-segredo",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

const TABELAS = [
  "profiles", "dados_privados", "cuidadoras", "servicos", "disponibilidade", "bloqueios",
  "pets", "pet_saude", "agendamentos", "pagamentos", "visitas", "avaliacoes", "avaliacoes_tutor",
  "verificacoes", "termos_aceitos", "suporte_chamados", "taxas",
];
const DIAS_GUARDAR = 30;

function csv(linhas: Record<string, unknown>[], colunas: string[]) {
  const esc = (v: unknown) => {
    const s = v == null ? "" : Array.isArray(v) ? v.join(" | ") : String(v);
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  // ";" e BOM para abrir certo no Excel em português
  return "﻿" + [colunas.join(";"), ...linhas.map((l) => colunas.map((c) => esc(l[c])).join(";"))].join("\n");
}

async function todas(admin: any, tabela: string) {
  const out: any[] = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await admin.from(tabela).select("*").range(de, de + 999);
    if (error) throw new Error(`${tabela}: ${error.message}`);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const corpo = await req.json().catch(() => ({}));

    // --- quem está chamando ---
    let origem: "automatico" | "moderador";
    const { data: cfg } = await admin.from("config_privada").select("valor").eq("chave", "backup_segredo").maybeSingle();
    const segredo = req.headers.get("x-backup-segredo");
    if (segredo && cfg?.valor && segredo === cfg.valor) {
      origem = "automatico";
    } else {
      const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
      const { data: { user } } = await admin.auth.getUser(token);
      if (!user) return json({ error: "Não autorizado" }, 401);
      const { data: mod } = await admin.from("moderadores").select("ativo").eq("profile_id", user.id).maybeSingle();
      if (!mod?.ativo) return json({ error: "Só moderadores" }, 403);
      origem = "moderador";

      if (corpo.acao === "baixar") {
        const caminho = String(corpo.caminho ?? "");
        if (!/^\d{4}-\d{2}-\d{2}_\d{4}\/[a-z_]+\.(json|csv)$/.test(caminho)) return json({ error: "Arquivo inválido" }, 400);
        const { data, error } = await admin.storage.from("backups").createSignedUrl(caminho, 600, { download: true });
        if (error) throw error;
        await admin.from("mod_log").insert({ moderador_id: user.id, acao: "baixar_backup", alvo: caminho });
        return json({ url: data.signedUrl });
      }
    }

    // --- monta o backup ---
    const dados: Record<string, any[]> = {};
    for (const t of TABELAS) dados[t] = await todas(admin, t);

    const emails: Record<string, string> = {};
    for (let pagina = 1; ; pagina++) {
      const { data, error } = await admin.auth.admin.listUsers({ page: pagina, perPage: 1000 });
      if (error) throw error;
      data.users.forEach((u) => { emails[u.id] = u.email ?? ""; });
      if (data.users.length < 1000) break;
    }

    const priv = Object.fromEntries(dados.dados_privados.map((d) => [d.id, d]));
    const cuid = Object.fromEntries(dados.cuidadoras.map((c) => [c.profile_id, c]));
    const ativos = dados.profiles.filter((p) => !p.excluido_em);
    const petsPorTutor: Record<string, number> = {};
    dados.pets.forEach((p) => { petsPorTutor[p.tutor_id] = (petsPorTutor[p.tutor_id] ?? 0) + 1; });

    const clientes = ativos.filter((p) => p.tipo === "tutor").map((p) => ({
      nome: p.nome, email: emails[p.id], telefone: priv[p.id]?.telefone, cidade: priv[p.id]?.cidade,
      bairro: priv[p.id]?.bairro, uf: priv[p.id]?.uf, pets: petsPorTutor[p.id] ?? 0, cadastro: p.created_at, id: p.id,
    }));
    const profissionais = ativos.filter((p) => p.tipo === "cuidadora").map((p) => ({
      nome: p.nome, email: emails[p.id], telefone: priv[p.id]?.telefone, cidade: priv[p.id]?.cidade,
      bairro: priv[p.id]?.bairro, uf: priv[p.id]?.uf, categorias: cuid[p.id]?.categorias,
      verificado: cuid[p.id]?.verificada ? "sim" : "não", ativo: cuid[p.id]?.ativa ? "sim" : "não",
      nota: cuid[p.id]?.nota_media, avaliacoes: cuid[p.id]?.total_avaliacoes, raio_km: cuid[p.id]?.raio_km,
      cadastro: p.created_at, id: p.id,
    }));

    const agora = new Date(Date.now() - 3 * 3600 * 1000); // horário de Brasília
    const pasta = agora.toISOString().slice(0, 16).replace("T", "_").replace(":", "");
    const completo = JSON.stringify({ gerado_em: new Date().toISOString(), origem, emails, tabelas: dados });
    const arquivos: [string, string, string][] = [
      ["completo.json", completo, "application/json"],
      ["clientes.csv", csv(clientes, ["nome", "email", "telefone", "cidade", "bairro", "uf", "pets", "cadastro", "id"]), "text/csv"],
      ["profissionais.csv", csv(profissionais, ["nome", "email", "telefone", "cidade", "bairro", "uf", "categorias", "verificado", "ativo", "nota", "avaliacoes", "raio_km", "cadastro", "id"]), "text/csv"],
    ];
    for (const [nome, conteudo, tipo] of arquivos) {
      const { error } = await admin.storage.from("backups").upload(`${pasta}/${nome}`, new Blob([conteudo], { type: tipo }), { upsert: true, contentType: tipo });
      if (error) throw error;
    }
    await admin.from("backups").insert({
      pasta, origem, clientes: clientes.length, profissionais: profissionais.length,
      pets: dados.pets.length, agendamentos: dados.agendamentos.length, tamanho_kb: Math.round(completo.length / 1024),
    });

    // apaga backups com mais de 30 dias
    const limite = new Date(Date.now() - DIAS_GUARDAR * 86400 * 1000).toISOString().slice(0, 10);
    const { data: pastas } = await admin.storage.from("backups").list("", { limit: 1000 });
    for (const p of pastas ?? []) {
      if (/^\d{4}-\d{2}-\d{2}_/.test(p.name) && p.name.slice(0, 10) < limite) {
        const { data: fs } = await admin.storage.from("backups").list(p.name);
        if (fs?.length) await admin.storage.from("backups").remove(fs.map((f) => `${p.name}/${f.name}`));
      }
    }

    return json({ ok: true, pasta, clientes: clientes.length, profissionais: profissionais.length });
  } catch (e) {
    console.error(e);
    return json({ error: (e as Error).message }, 500);
  }
});
