// Captura automática de erros do app: vão para o painel de moderação (aba Erros).
// Não envia senhas, tokens nem parâmetros da URL.
import { supabase } from "./supabase";

let app = "?";
const enviados = new Set<string>();

export async function registrarErro(mensagem: string, pilha?: string) {
  const chave = mensagem.slice(0, 200);
  if (enviados.has(chave) || enviados.size > 20) return;  // no máx. 20 erros diferentes por sessão
  enviados.add(chave);
  try {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return;                               // só de usuários logados
    await supabase.rpc("registrar_erro", {
      p_app: app, p_mensagem: mensagem, p_pilha: (pilha ?? "").slice(0, 3000),
      p_url: location.origin + location.pathname, p_navegador: navigator.userAgent, p_versao: location.host,
    });
  } catch { /* nunca quebra o app */ }
}

export function iniciarMonitorErros(nomeApp: "tutor" | "pro") {
  app = nomeApp;
  window.addEventListener("error", (e) => {
    if (!e.message || /ResizeObserver loop/.test(e.message)) return;
    registrarErro(e.message, e.error?.stack ?? `${e.filename}:${e.lineno}:${e.colno}`);
  });
  window.addEventListener("unhandledrejection", (e) => {
    const r: any = e.reason;
    const msg = r?.message ?? String(r);
    if (/Failed to fetch|NetworkError|Load failed/.test(msg)) return;  // sem internet não é erro do app
    registrarErro(msg, r?.stack);
  });
}

export function infoDispositivo() {
  const n: any = navigator;
  return `${navigator.userAgent.slice(0, 200)} · tela ${screen.width}x${screen.height}` +
    `${n.connection?.effectiveType ? " · rede " + n.connection.effectiveType : ""} · ${location.host}`;
}
