// Utilitários compartilhados das funções Pix (Woovi)
export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// Produção: https://api.woovi.com  |  Testes: https://api.woovi-sandbox.com
export const WOOVI_API = Deno.env.get("WOOVI_API_URL") ?? "https://api.woovi.com";
const WOOVI_APP_ID = Deno.env.get("WOOVI_APP_ID") ?? "";

export async function woovi(path: string, init: RequestInit = {}) {
  if (!WOOVI_APP_ID) throw new Error("WOOVI_APP_ID não configurado");
  const res = await fetch(`${WOOVI_API}${path}`, {
    ...init,
    headers: {
      Authorization: WOOVI_APP_ID,
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(init.headers ?? {}),
    },
  });
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
  if (!res.ok) {
    throw new Error(`Woovi ${res.status}: ${data?.error ?? text}`);
  }
  return data;
}
