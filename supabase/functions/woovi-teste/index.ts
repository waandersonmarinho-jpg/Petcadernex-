// Teste de conexão com a Woovi (só leitura, nenhuma cobrança). Exige o segredo interno.
// Publicar SEM verificação de JWT.
import { createClient } from "npm:@supabase/supabase-js@2";
import { woovi, json } from "../_shared/woovi.ts";

Deno.serve(async (req) => {
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: cfg } = await admin.from("config_privada").select("valor").eq("chave", "backup_segredo").maybeSingle();
  if (!cfg?.valor || req.headers.get("x-backup-segredo") !== cfg.valor) return json({ error: "Não autorizado" }, 401);
  const out: Record<string, unknown> = { appid_configurado: !!Deno.env.get("WOOVI_APP_ID") };
  try { const c = await woovi("/api/v1/charge?limit=1"); out.cobrancas = "ok"; out.total_cobrancas = c?.pageInfo?.totalCount ?? null; }
  catch (e) { out.cobrancas = (e as Error).message.slice(0, 200); }
  try { const s = await woovi("/api/v1/subaccount"); out.subcontas = "ok"; out.total_subcontas = (s?.subAccounts ?? s?.subaccounts ?? []).length; }
  catch (e) { out.subcontas = (e as Error).message.slice(0, 200); }
  return json(out);
});
