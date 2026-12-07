// Envio do GPS da cuidadora (passeio ao vivo) e presença "online".
import { useEffect, useRef, useState } from "react";
import { supabase, MODOS_GPS, metros, type ModoGps } from "@petcadernex/shared";

type PontoFila = {
  visita_id: string; lat: number; lng: number; precisao_m: number | null; altitude_m: number | null;
  velocidade_ms: number | null; direcao: number | null; registrado_em: string;
};

const CHAVE_FILA = "pc-fila-gps";
const lerFila = (): PontoFila[] => { try { return JSON.parse(localStorage.getItem(CHAVE_FILA) || "[]"); } catch { return []; } };
const salvarFila = (f: PontoFila[]) => { try { localStorage.setItem(CHAVE_FILA, JSON.stringify(f.slice(-3000))); } catch { /* cheio */ } };

/** Mantém a tela ligada durante o passeio (Wake Lock API) */
function useTelaLigada(ativo: boolean) {
  useEffect(() => {
    if (!ativo || !("wakeLock" in navigator)) return;
    let lock: any = null;
    const pedir = async () => { try { lock = await (navigator as any).wakeLock.request("screen"); } catch { /* sem suporte */ } };
    const aoVoltar = () => { if (document.visibilityState === "visible") pedir(); };
    pedir();
    document.addEventListener("visibilitychange", aoVoltar);
    return () => { document.removeEventListener("visibilitychange", aoVoltar); lock?.release?.(); };
  }, [ativo]);
}

export function useEnvioGps(visitaId: string | null, modo: ModoGps) {
  const [ultimo, setUltimo] = useState<GeolocationPosition | null>(null);
  const [enviados, setEnviados] = useState(0);
  const [pendentes, setPendentes] = useState(lerFila().length);
  const [erro, setErro] = useState<string | null>(null);
  const ref = useRef<{ t: number; lat: number; lng: number } | null>(null);
  const enviando = useRef(false);

  useTelaLigada(!!visitaId);

  async function descarregar() {
    if (enviando.current || !navigator.onLine) return;
    const fila = lerFila();
    if (!fila.length) return;
    enviando.current = true;
    const lote = fila.slice(0, 200);
    const { error } = await supabase.from("rastreio").insert(lote);
    enviando.current = false;
    if (!error) {
      const resto = lerFila().slice(lote.length);
      salvarFila(resto); setPendentes(resto.length); setEnviados((n) => n + lote.length);
      if (resto.length) descarregar();
    } else if (error.code === "42501") {
      // visita já encerrada: descarta pontos antigos
      salvarFila([]); setPendentes(0);
    }
  }

  useEffect(() => {
    if (!visitaId) return;
    if (!navigator.geolocation) { setErro("Este aparelho não tem GPS disponível."); return; }
    const cfg = MODOS_GPS[modo];
    ref.current = null;

    const id = navigator.geolocation.watchPosition((pos) => {
      setUltimo(pos); setErro(null);
      const c = pos.coords;
      if (c.accuracy > cfg.precisaoMaxM * 2) return; // sinal fraco demais
      const agora = Date.now();
      const r = ref.current;
      if (r) {
        const d = metros(r, { lat: c.latitude, lng: c.longitude });
        if (agora - r.t < cfg.intervaloMs && d < cfg.distanciaMinM * 3) return;
        if (d < cfg.distanciaMinM && agora - r.t < cfg.intervaloMs * 3) return; // parado: envia menos
      }
      ref.current = { t: agora, lat: c.latitude, lng: c.longitude };
      const fila = lerFila();
      fila.push({
        visita_id: visitaId, lat: c.latitude, lng: c.longitude,
        precisao_m: Math.round(c.accuracy), altitude_m: c.altitude, velocidade_ms: c.speed, direcao: c.heading,
        registrado_em: new Date(pos.timestamp).toISOString(),
      });
      salvarFila(fila); setPendentes(fila.length);
      descarregar();
    }, (e) => {
      setErro(e.code === 1 ? "Permita o acesso à localização para o tutor acompanhar o passeio." : "Procurando sinal de GPS...");
    }, { enableHighAccuracy: cfg.altaPrecisao, maximumAge: cfg.altaPrecisao ? 0 : 15000, timeout: 30000 });

    const t = setInterval(descarregar, 10_000);
    window.addEventListener("online", descarregar);
    return () => { navigator.geolocation.clearWatch(id); clearInterval(t); window.removeEventListener("online", descarregar); };
  }, [visitaId, modo]); // eslint-disable-line react-hooks/exhaustive-deps

  return { ultimo, enviados, pendentes, erro };
}

/** Botão "Ficar online": mostra a cuidadora no mapa dos tutores */
export function useOnline(cuidadoraId?: string) {
  const [online, setOnlineState] = useState(() => { try { return localStorage.getItem("pc-online") === "1"; } catch { return false; } });
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!cuidadoraId) return;
    if (!online) {
      supabase.from("cuidadoras_online").delete().eq("cuidadora_id", cuidadoraId).then(() => {});
      return;
    }
    let ultimoEnvio = 0;
    const id = navigator.geolocation.watchPosition(async (p) => {
      if (Date.now() - ultimoEnvio < 60_000) return; // a cada 1 min
      ultimoEnvio = Date.now();
      const { error } = await supabase.from("cuidadoras_online").upsert({
        cuidadora_id: cuidadoraId, lat: p.coords.latitude, lng: p.coords.longitude,
        precisao_m: p.coords.accuracy, atualizado_em: new Date().toISOString(),
      });
      setErro(error ? error.message : null);
    }, () => setErro("Permita a localização para aparecer no mapa."), { enableHighAccuracy: false, maximumAge: 60000 });
    return () => navigator.geolocation.clearWatch(id);
  }, [online, cuidadoraId]);

  function setOnline(v: boolean) {
    setOnlineState(v);
    try { localStorage.setItem("pc-online", v ? "1" : "0"); } catch { /* ignore */ }
  }
  return { online, setOnline, erro };
}
