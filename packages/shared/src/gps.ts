// Cálculos do GPS: distância, velocidade, subida/descida e série para o gráfico.
import { supabase } from "./supabase";

export type Ponto = {
  id?: number;
  lat: number;
  lng: number;
  precisao_m?: number | null;
  altitude_m?: number | null;
  velocidade_ms?: number | null;
  direcao?: number | null;
  registrado_em: string;
};

export type ModoGps = "padrao" | "profissional";

/** Configuração dos dois modelos de GPS */
export const MODOS_GPS: Record<ModoGps, {
  nome: string; descricao: string; altaPrecisao: boolean;
  intervaloMs: number; distanciaMinM: number; precisaoMaxM: number;
}> = {
  padrao: {
    nome: "GPS Padrão",
    descricao: "Economiza bateria. Envia a posição a cada 20 s.",
    altaPrecisao: false, intervaloMs: 20_000, distanciaMinM: 15, precisaoMaxM: 80,
  },
  profissional: {
    nome: "GPS Profissional",
    descricao: "Alta precisão, envia a cada 4 s com altitude e velocidade. Gasta mais bateria.",
    altaPrecisao: true, intervaloMs: 4_000, distanciaMinM: 4, precisaoMaxM: 30,
  },
};

export function metros(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Média móvel simples para suavizar ruído do GPS */
function suavizar(v: (number | null)[], janela = 5): (number | null)[] {
  return v.map((_, i) => {
    const ini = Math.max(0, i - Math.floor(janela / 2)), fim = Math.min(v.length, ini + janela);
    const ok = v.slice(ini, fim).filter((x): x is number => x != null);
    return ok.length ? ok.reduce((s, x) => s + x, 0) / ok.length : null;
  });
}

export type PontoSerie = {
  i: number; distM: number; seg: number; alt: number | null; velKmh: number | null;
  lat: number; lng: number; hora: string;
};

export type Estatisticas = {
  distanciaM: number; duracaoSeg: number; velMediaKmh: number; velMaxKmh: number;
  subidaM: number; descidaM: number; altMin: number | null; altMax: number | null;
  precisaoMediaM: number | null; pontosValidos: number; parado: boolean;
  serie: PontoSerie[];
};

export function calcular(pontos: Ponto[], precisaoMax = 50): Estatisticas {
  const ok = pontos
    .filter((p) => p.precisao_m == null || p.precisao_m <= precisaoMax)
    .sort((a, b) => +new Date(a.registrado_em) - +new Date(b.registrado_em));

  const vazio: Estatisticas = {
    distanciaM: 0, duracaoSeg: 0, velMediaKmh: 0, velMaxKmh: 0, subidaM: 0, descidaM: 0,
    altMin: null, altMax: null, precisaoMediaM: null, pontosValidos: ok.length, parado: true, serie: [],
  };
  if (!ok.length) return vazio;

  const t0 = +new Date(ok[0].registrado_em);
  let dist = 0;
  const brutos: { distM: number; seg: number; velCalc: number | null }[] = [];
  ok.forEach((p, i) => {
    let velCalc: number | null = null;
    if (i > 0) {
      const d = metros(ok[i - 1], p);
      const dt = (+new Date(p.registrado_em) - +new Date(ok[i - 1].registrado_em)) / 1000;
      // ignora "saltos" impossíveis para um cão (> 40 km/h)
      if (dt > 0 && d / dt < 11) { dist += d; velCalc = (d / dt) * 3.6; }
    }
    brutos.push({ distM: dist, seg: (+new Date(p.registrado_em) - t0) / 1000, velCalc });
  });

  const alts = suavizar(ok.map((p) => p.altitude_m ?? null), 5);
  const vels = suavizar(ok.map((p, i) => p.velocidade_ms != null ? p.velocidade_ms * 3.6 : brutos[i].velCalc), 3);

  let subida = 0, descida = 0, ref: number | null = null;
  for (const a of alts) {
    if (a == null) continue;
    if (ref == null) { ref = a; continue; }
    const diff = a - ref;
    if (Math.abs(diff) >= 2) { diff > 0 ? (subida += diff) : (descida -= diff); ref = a; } // limiar de 2 m contra ruído
  }

  const altsOk = alts.filter((x): x is number => x != null);
  const velsOk = vels.filter((x): x is number => x != null);
  const precs = ok.map((p) => p.precisao_m).filter((x): x is number => x != null);
  const dur = brutos[brutos.length - 1].seg;
  const ultimo = ok[ok.length - 1];

  return {
    distanciaM: dist,
    duracaoSeg: dur,
    velMediaKmh: dur > 0 ? (dist / dur) * 3.6 : 0,
    velMaxKmh: velsOk.length ? Math.max(...velsOk) : 0,
    subidaM: subida,
    descidaM: descida,
    altMin: altsOk.length ? Math.min(...altsOk) : null,
    altMax: altsOk.length ? Math.max(...altsOk) : null,
    precisaoMediaM: precs.length ? precs.reduce((s, x) => s + x, 0) / precs.length : null,
    pontosValidos: ok.length,
    parado: (Date.now() - +new Date(ultimo.registrado_em)) > 90_000,
    serie: ok.map((p, i) => ({
      i, distM: brutos[i].distM, seg: brutos[i].seg, alt: alts[i], velKmh: vels[i],
      lat: p.lat, lng: p.lng, hora: p.registrado_em,
    })),
  };
}

/** Carrega os pontos de uma visita e escuta os novos em tempo real */
export function escutarRastreio(visitaId: string, aoMudar: (pontos: Ponto[]) => void) {
  let pontos: Ponto[] = [];
  let ativo = true;

  supabase.from("rastreio").select("*").eq("visita_id", visitaId)
    .order("registrado_em").limit(5000)
    .then(({ data }) => { if (ativo && data) { pontos = data as Ponto[]; aoMudar(pontos); } });

  const canal = supabase.channel(`rastreio-${visitaId}`)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "rastreio", filter: `visita_id=eq.${visitaId}` },
      (msg) => {
        const p = msg.new as Ponto;
        if (pontos.some((x) => x.id === p.id)) return;
        pontos = [...pontos, p];
        aoMudar(pontos);
      })
    .subscribe();

  return () => { ativo = false; supabase.removeChannel(canal); };
}
