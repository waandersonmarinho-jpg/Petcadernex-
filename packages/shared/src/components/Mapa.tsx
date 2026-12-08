// Mapa base: Satélite com nomes de ruas por cima,
// GPS ao vivo (ponto azul + precisão + direção) e nome da rua atual. Sem chave de API.
import { useEffect, useRef, useState, type RefObject } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { metros } from "../gps";

export type Camada = "satelite";

type Def = { nome: string; url: string; attr: string; maxNativeZoom: number; subdomains?: string; rotulos?: string[] };
const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services";
const CAMADAS: Record<Camada, Def> = {
  satelite: {
    nome: "Satélite",
    url: `${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`,
    attr: "Imagens © Esri, Maxar, Earthstar Geographics",
    maxNativeZoom: 19,
    // camadas de nomes por cima da foto (modo híbrido)
    rotulos: [
      `${ESRI}/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}`,
      `${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`,
    ],
  },
};
const ZOOM_MAX = 20;

/** Ícone redondo (evita o problema de ícones padrão do Leaflet no Vite) */
export function iconeBolinha(cor: string, tamanho = 18, texto = "") {
  return L.divIcon({
    className: "",
    iconSize: [tamanho, tamanho],
    iconAnchor: [tamanho / 2, tamanho / 2],
    html: `<div class="mk" style="background:${cor};width:${tamanho}px;height:${tamanho}px">${texto}</div>`,
  });
}

export function iconeFoto(url: string | null, online: boolean) {
  const img = url ? `<img src="${url}" alt=""/>` : "🐾";
  return L.divIcon({
    className: "",
    iconSize: [44, 44],
    iconAnchor: [22, 22],
    html: `<div class="mk-foto ${online ? "on" : ""}">${img}</div>`,
  });
}

// Seta de navegação (gira com o rumo); a rotação é feita direto no elemento, sem recriar o ícone
function iconeSeta() {
  // bolinha branca com um cachorrinho visto de cima; o bico azul aponta para a direção
  return L.divIcon({
    className: "", iconSize: [48, 48], iconAnchor: [24, 24],
    html: `<div class="mk-nav"><div class="mk-nav-pulso"></div><svg class="mk-nav-seta" viewBox="0 0 48 48" width="48" height="48">
      <path d="M24 0 L29.5 6.8 L18.5 6.8 Z" fill="#1E6FE8"/>
      <circle cx="24" cy="24" r="17.5" fill="#fff" stroke="#1E6FE8" stroke-width="3"/>
      <g transform="translate(24 24) scale(.7) translate(-20 -21)" fill="#1E6FE8" stroke="#1E6FE8" stroke-width="1.2" stroke-linejoin="round">
        <path d="M20 32 Q24 35.5 21.5 39" fill="none" stroke-width="2.8" stroke-linecap="round"/>
        <rect x="8.5" y="15.5" width="4.4" height="7.5" rx="2.2" transform="rotate(-25 10.7 19.2)"/>
        <rect x="27.1" y="15.5" width="4.4" height="7.5" rx="2.2" transform="rotate(25 29.3 19.2)"/>
        <rect x="9" y="26" width="4.4" height="7.5" rx="2.2" transform="rotate(25 11.2 29.7)"/>
        <rect x="26.6" y="26" width="4.4" height="7.5" rx="2.2" transform="rotate(-25 28.8 29.7)"/>
        <ellipse cx="20" cy="24" rx="7.5" ry="10"/>
        <ellipse cx="12.8" cy="10" rx="2.8" ry="5" transform="rotate(40 12.8 10)" fill="#154489" stroke="#154489"/>
        <ellipse cx="27.2" cy="10" rx="2.8" ry="5" transform="rotate(-40 27.2 10)" fill="#154489" stroke="#154489"/>
        <ellipse cx="20" cy="10" rx="5.8" ry="6.5"/>
        <ellipse cx="20" cy="4.4" rx="1.8" ry="1.3" fill="#10233F" stroke="none"/>
      </g></svg></div>`,
  });
}

/* ---------- Bússola (sensor do celular), leve: filtro suave + no máx. ~20 atualizações/s ---------- */
const PONTOS = ["N", "NE", "L", "SE", "S", "SO", "O", "NO"];
export const pontoCardeal = (g: number) => PONTOS[Math.round((((g % 360) + 360) % 360) / 45) % 8];

/** diferença angular pelo caminho mais curto (-180..180) */
const difAng = (a: number, b: number) => ((b - a + 540) % 360) - 180;

/** Lê a bússola do celular sem re-renderizar a tela: entrega o rumo por callback (no máx. 1x por quadro) */
export function useBussola(ativa: boolean, aoRumo: (graus: number) => void) {
  const [ativo, setAtivo] = useState(false);
  const [precisaPermissao, setPrecisaPermissao] = useState(false);
  const liga = useRef<() => void>(() => {});
  const cb = useRef(aoRumo);
  cb.current = aoRumo;

  useEffect(() => {
    if (!ativa || typeof window === "undefined" || !("DeviceOrientationEvent" in window)) return;
    let suave: number | null = null, raf = 0;
    const tela = () => (screen.orientation?.angle ?? (window as any).orientation ?? 0) as number;
    function leitura(e: DeviceOrientationEvent & { webkitCompassHeading?: number }) {
      let g: number | null = null;
      if (typeof e.webkitCompassHeading === "number") g = e.webkitCompassHeading;          // iPhone
      else if (e.absolute && e.alpha != null) g = 360 - e.alpha;                            // Android
      if (g == null) return;
      g = (g + tela() + 360) % 360;
      suave = suave == null ? g : (suave + difAng(suave, g) * 0.15 + 360) % 360;           // filtro passa-baixa
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (suave != null) cb.current(suave); });
    }
    const absEvt = "ondeviceorientationabsolute" in window;
    const ouvir = () => { setAtivo(true); window.addEventListener(absEvt ? "deviceorientationabsolute" : "deviceorientation", leitura as any, { passive: true }); };
    const DOE = DeviceOrientationEvent as any;
    if (typeof DOE.requestPermission === "function") {
      // iPhone: precisa de um toque do usuário para liberar o sensor
      setPrecisaPermissao(true);
      liga.current = () => DOE.requestPermission().then((r: string) => { if (r === "granted") { setPrecisaPermissao(false); ouvir(); } }).catch(() => {});
    } else ouvir();
    return () => {
      window.removeEventListener("deviceorientationabsolute", leitura as any);
      window.removeEventListener("deviceorientation", leitura as any);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [ativa]);

  return { ativo, precisaPermissao, pedirPermissao: () => liga.current() };
}

function Bussola({ discoRef, textoRef, aoTocar, alerta, ligada }: {
  discoRef: RefObject<SVGGElement>; textoRef: RefObject<HTMLSpanElement>;
  aoTocar: () => void; alerta?: boolean; ligada: boolean;
}) {
  return (
    <button className={`bussola ${ligada ? "" : "off"}`} onClick={aoTocar} aria-label="Bússola">
      <svg viewBox="0 0 64 64" width="58" height="58">
        <g ref={discoRef} className="bussola-disco">
          <circle cx="32" cy="32" r="29" className="bussola-aro" />
          {Array.from({ length: 24 }, (_, i) => (
            <line key={i} x1="32" y1="5" x2="32" y2={i % 6 === 0 ? 11 : 8} className="bussola-traco" transform={`rotate(${i * 15} 32 32)`} />
          ))}
          <text x="32" y="19" className="bussola-n">N</text>
          <text x="49" y="35" className="bussola-l">L</text>
          <text x="32" y="52" className="bussola-l">S</text>
          <text x="15" y="35" className="bussola-l">O</text>
          <path d="M32 22 L36 32 L32 30 L28 32 Z" fill="#E53935" />
          <path d="M32 42 L36 32 L32 34 L28 32 Z" className="bussola-sul" />
        </g>
        <path d="M32 1 L35 6 L29 6 Z" className="bussola-indice" />
      </svg>
      <span ref={textoRef} className="bussola-graus">{alerta ? "Tocar" : "—"}</span>
    </button>
  );
}

/* ---------- Nome da rua (OpenStreetMap / Nominatim) ---------- */
type Pt = { lat: number; lng: number };
const cacheRua = new Map<string, string>();
let ultimaConsulta = 0;

async function nomeDaRua(p: Pt): Promise<string | null> {
  const chave = `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`;
  if (cacheRua.has(chave)) return cacheRua.get(chave)!;
  const espera = 1100 - (Date.now() - ultimaConsulta); // regra do serviço: no máx. 1 consulta/s
  if (espera > 0) await new Promise((r) => setTimeout(r, espera));
  ultimaConsulta = Date.now();
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&accept-language=pt-BR&lat=${p.lat}&lon=${p.lng}`);
    if (!r.ok) return null;
    const j = await r.json();
    const a = j.address ?? {};
    const rua = a.road ?? a.pedestrian ?? a.footway ?? a.path ?? a.square ?? a.park;
    const bairro = a.suburb ?? a.neighbourhood ?? a.quarter ?? a.city_district;
    const cidade = a.city ?? a.town ?? a.village ?? a.municipality;
    const txt = [rua ? `${rua}${a.house_number ? ", " + a.house_number : ""}` : null, bairro, cidade].filter(Boolean).join(" · ");
    if (txt) cacheRua.set(chave, txt);
    return txt || null;
  } catch { return null; }
}

/** Nome da rua de um ponto; só consulta de novo quando anda mais de 25 m */
export function useNomeRua(p: Pt | null | undefined) {
  const [nome, setNome] = useState<string | null>(null);
  const ultimo = useRef<Pt | null>(null);
  useEffect(() => {
    if (!p) return;
    if (ultimo.current && metros(ultimo.current, p) < 25) return;
    ultimo.current = p;
    let vivo = true;
    nomeDaRua(p).then((n) => { if (vivo && n) setNome(n); });
    return () => { vivo = false; };
  }, [p?.lat, p?.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  return nome;
}

/* ---------- Mapa ---------- */
export function MapaBase({ centro, zoom = 14, altura = 320, aoCriar, meuGps = false, endereco, aoMeuLocal }: {
  centro: [number, number];
  zoom?: number;
  altura?: number | string;
  aoCriar: (mapa: L.Map) => void | (() => void);
  /** mostra a sua posição ao vivo (ponto azul com precisão e direção) */
  meuGps?: boolean;
  /** ponto cujo nome de rua aparece no rodapé do mapa (se não vier, usa o seu GPS) */
  endereco?: [number, number] | null;
  aoMeuLocal?: (p: { lat: number; lng: number; precisao: number }) => void;
}) {
  const div = useRef<HTMLDivElement>(null);
  const mapa = useRef<L.Map | null>(null);
  const tiles = useRef<L.TileLayer[]>([]);
  const eu = useRef<{ mk: L.Marker; circ: L.Circle; de: L.LatLng; anim: number } | null>(null);
  const centrou = useRef(false);
  const angSeta = useRef(0);
  const [seguir, setSeguir] = useState(true);
  const seguirRef = useRef(true);
  seguirRef.current = seguir;
  const discoRef = useRef<SVGGElement>(null);
  const textoRef = useRef<HTMLSpanElement>(null);
  const angDisco = useRef(0);
  const rumoGps = useRef<number | null>(null);
  const ultimoTexto = useRef(0);

  // gira a seta (e a bússola) direto no elemento, sem re-renderizar a tela
  function girarSeta(rumo: number) {
    const el = eu.current?.mk.getElement()?.querySelector(".mk-nav-seta") as SVGElement | null;
    if (!el) return;
    angSeta.current += difAng(angSeta.current % 360, rumo);
    el.style.transform = `rotate(${angSeta.current}deg)`;
    el.style.opacity = "1";
  }
  const bussola = useBussola(meuGps, (g) => {
    angDisco.current += difAng(angDisco.current % 360, g);
    if (discoRef.current) discoRef.current.style.transform = `rotate(${-angDisco.current}deg)`;
    const agora = performance.now();
    if (textoRef.current && agora - ultimoTexto.current > 250) {
      ultimoTexto.current = agora;
      textoRef.current.textContent = `${pontoCardeal(g)} ${Math.round(g)}°`;
    }
    if (rumoGps.current == null) girarSeta(g);     // parado: a seta segue a bússola
  });
  const camada: Camada = "satelite";
  const [pos, setPos] = useState<{ lat: number; lng: number; precisao: number; direcao: number | null } | null>(null);
  const [gpsErro, setGpsErro] = useState<string | null>(null);

  useEffect(() => {
    if (!div.current) return;
    const m = L.map(div.current, { zoomControl: true, attributionControl: true, maxZoom: ZOOM_MAX, zoomSnap: 0.5 }).setView(centro, zoom);
    m.on("dragstart", () => setSeguir(false));
    L.control.scale({ metric: true, imperial: false, position: "bottomleft" }).addTo(m);
    mapa.current = m;
    const limpar = aoCriar(m);
    setTimeout(() => m.invalidateSize(), 200);
    return () => { if (typeof limpar === "function") limpar(); m.remove(); mapa.current = null; eu.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const m = mapa.current;
    if (!m) return;
    tiles.current.forEach((t) => t.remove());
    const c = CAMADAS[camada];
    const opc = { maxZoom: ZOOM_MAX, maxNativeZoom: c.maxNativeZoom, detectRetina: false, crossOrigin: true, keepBuffer: 2 } as L.TileLayerOptions;
    const base = L.tileLayer(c.url, { ...opc, attribution: c.attr, ...(c.subdomains ? { subdomains: c.subdomains } : {}) }).addTo(m);
    tiles.current = [base, ...(c.rotulos ?? []).map((u) => L.tileLayer(u, { ...opc, pane: "overlayPane" }).addTo(m))];
  }, [camada]);

  // GPS ao vivo em alta precisão
  useEffect(() => {
    if (!meuGps || !navigator.geolocation) return;
    const id = navigator.geolocation.watchPosition(
      (p) => {
        setGpsErro(null);
        // rumo do GPS só vale andando (acima de ~4 km/h); parado, quem manda é a bússola
        const andando = (p.coords.speed ?? 0) > 1.1 && p.coords.heading != null && !Number.isNaN(p.coords.heading);
        const novo = { lat: p.coords.latitude, lng: p.coords.longitude, precisao: p.coords.accuracy, direcao: andando ? p.coords.heading : null };
        // ignora leituras muito ruins quando já há uma boa
        setPos((ant) => (ant && novo.precisao > 150 && ant.precisao < novo.precisao / 2 ? ant : novo));
        aoMeuLocal?.(novo);
      },
      (e) => setGpsErro(e.code === 1 ? "GPS sem permissão" : "Procurando sinal de GPS..."),
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [meuGps]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const m = mapa.current;
    if (!m || !pos) return;
    const ll: L.LatLngExpression = [pos.lat, pos.lng];
    if (!eu.current) {
      const circ = L.circle(ll, { radius: pos.precisao, color: "#1E5BB8", weight: 1, opacity: 0.4, fillColor: "#3B82F6", fillOpacity: 0.12, interactive: false }).addTo(m);
      const mk = L.marker(ll, { icon: iconeSeta(), zIndexOffset: 1000, interactive: false }).addTo(m);
      eu.current = { mk, circ, de: L.latLng(ll), anim: 0 };
    } else {
      // desliza suavemente até a nova posição (acompanha o ritmo do GPS, ~1 s)
      const e = eu.current;
      cancelAnimationFrame(e.anim);
      const de = e.mk.getLatLng(), para = L.latLng(ll), t0 = performance.now(), dur = 900;
      const passo = (t: number) => {
        const k = Math.min(1, (t - t0) / dur), f = 1 - Math.pow(1 - k, 3);
        e.mk.setLatLng([de.lat + (para.lat - de.lat) * f, de.lng + (para.lng - de.lng) * f]);
        if (k < 1) e.anim = requestAnimationFrame(passo);
        else e.circ.setLatLng(para).setRadius(pos.precisao);   // círculo só no fim (mais leve)
      };
      e.anim = requestAnimationFrame(passo);
      if (seguirRef.current) m.panTo(para, { animate: true, duration: 0.8, easeLinearity: 0.5 });
    }
    if (!centrou.current) { centrou.current = true; m.setView(ll, Math.max(m.getZoom(), 16)); }
  }, [pos]);

  // andando: a seta segue o rumo do GPS
  useEffect(() => {
    rumoGps.current = pos?.direcao ?? null;
    if (rumoGps.current != null) girarSeta(rumoGps.current);
  }, [pos]); // eslint-disable-line react-hooks/exhaustive-deps

  const pontoRua = endereco ? { lat: endereco[0], lng: endereco[1] } : pos;
  const rua = useNomeRua(pontoRua);

  function centralizar() {
    const m = mapa.current;
    setSeguir(true);
    if (m && pos) m.setView([pos.lat, pos.lng], Math.max(m.getZoom(), 17), { animate: true });
  }

  return (
    <div className="mapa-wrap" style={{ height: altura }}>
      <div ref={div} className="mapa" />
      {meuGps && (
        <Bussola discoRef={discoRef} textoRef={textoRef} ligada={bussola.ativo} alerta={bussola.precisaPermissao} aoTocar={() => { if (bussola.precisaPermissao) bussola.pedirPermissao(); else centralizar(); }} />
      )}
      {meuGps && (
        <button className={`mapa-eu ${seguir ? "seguindo" : ""}`} aria-label="Seguir minha posição" onClick={centralizar} disabled={!pos}>
          <svg viewBox="0 0 24 24" width="22" height="22"><circle cx="12" cy="12" r="4" fill="currentColor" /><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M12 1v4M12 19v4M1 12h4M19 12h4" stroke="currentColor" strokeWidth="2" /></svg>
        </button>
      )}
      {(rua || (meuGps && (pos || gpsErro))) && (
        <div className="mapa-rua">
          <span className="mapa-rua-nome">📍 {rua ?? (gpsErro || "Buscando nome da rua...")}</span>
          {meuGps && pos && !endereco && <span className={`mapa-precisao ${pos.precisao <= 20 ? "boa" : pos.precisao <= 60 ? "media" : "ruim"}`}>±{Math.round(pos.precisao)} m</span>}
        </div>
      )}
    </div>
  );
}
