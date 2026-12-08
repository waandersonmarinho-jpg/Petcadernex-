// Notificações push: pedir permissão e registrar este aparelho
import { supabase } from "./supabase";

// Chave pública VAPID (a privada fica só no banco, em config_privada)
export const VAPID_PUBLICA = "BEMY-K1UoWThLwrapYdnR3jauViMs7atSbkG3f2CRK0kG0uAmIkxpRQsyJ7-hOIe5o9dql6be_Jxf-Yp3XCoUpU";

function base64ParaBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const bin = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export const ehIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
export const instaladoNaTela = () =>
  window.matchMedia?.("(display-mode: standalone)").matches || (navigator as any).standalone === true;

export type EstadoPush = "ativo" | "inativo" | "bloqueado" | "instalar" | "sem-suporte";

export async function estadoPush(): Promise<EstadoPush> {
  if (ehIOS() && !instaladoNaTela()) return "instalar";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "sem-suporte";
  if (Notification.permission === "denied") return "bloqueado";
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === "granted" ? "ativo" : "inativo";
}

async function registroSW() {
  const existente = await navigator.serviceWorker.getRegistration();
  if (existente) return existente;
  return await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, rej) => setTimeout(() => rej(new Error("O app ainda está carregando. Tente de novo em alguns segundos.")), 10000)),
  ]);
}

/** Pede permissão, inscreve este aparelho e salva no banco */
export async function ativarPush(app: "tutor" | "pro") {
  const estado = await estadoPush();
  if (estado === "instalar") throw new Error("No iPhone, instale o app na tela inicial (Compartilhar → Adicionar à Tela de Início) e abra por lá.");
  if (estado === "sem-suporte") throw new Error("Este navegador não aceita notificações. Use o Chrome.");
  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw new Error("Permissão negada. Libere as notificações nas configurações do navegador.");
  const reg = await registroSW();
  const sub = (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64ParaBytes(VAPID_PUBLICA) }));
  const j = sub.toJSON() as any;
  const { error } = await supabase.rpc("registrar_push", {
    p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_app: app,
    p_user_agent: navigator.userAgent.slice(0, 200),
  });
  if (error) throw error;
}

/** Garante que a inscrição deste aparelho está salva (ex.: depois de trocar de conta) */
export async function sincronizarPush(app: "tutor" | "pro") {
  try { if ((await estadoPush()) === "ativo") await ativarPush(app); } catch { /* silencioso */ }
}

/** Desliga as notificações neste aparelho */
export async function desativarPush() {
  const reg = await navigator.serviceWorker?.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await supabase.from("push_inscricoes").delete().eq("endpoint", sub.endpoint);
  await sub.unsubscribe();
}
