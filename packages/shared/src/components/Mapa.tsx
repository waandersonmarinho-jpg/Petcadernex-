// Mapa base com 3 camadas: Ruas, Relevo e Satélite (sem chave de API).
import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

export type Camada = "ruas" | "relevo" | "satelite";

const CAMADAS: Record<Camada, { nome: string; url: string; attr: string; maxZoom: number }> = {
  ruas: {
    nome: "Ruas",
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attr: "© OpenStreetMap",
    maxZoom: 19,
  },
  relevo: {
    nome: "Relevo",
    url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
    attr: "© OpenStreetMap, SRTM | © OpenTopoMap (CC-BY-SA)",
    maxZoom: 17,
  },
  satelite: {
    nome: "Satélite",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attr: "Imagens © Esri, Maxar, Earthstar Geographics",
    maxZoom: 19,
  },
};

function camadaSalva(): Camada {
  try { return (localStorage.getItem("pc-camada") as Camada) || "ruas"; } catch { return "ruas"; }
}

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

export function MapaBase({ centro, zoom = 14, altura = 320, aoCriar }: {
  centro: [number, number];
  zoom?: number;
  altura?: number | string;
  aoCriar: (mapa: L.Map) => void | (() => void);
}) {
  const div = useRef<HTMLDivElement>(null);
  const mapa = useRef<L.Map | null>(null);
  const tiles = useRef<L.TileLayer | null>(null);
  const [camada, setCamada] = useState<Camada>(camadaSalva());

  useEffect(() => {
    if (!div.current) return;
    const m = L.map(div.current, { zoomControl: true, attributionControl: true }).setView(centro, zoom);
    mapa.current = m;
    const limpar = aoCriar(m);
    setTimeout(() => m.invalidateSize(), 200);
    return () => { if (typeof limpar === "function") limpar(); m.remove(); mapa.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const m = mapa.current;
    if (!m) return;
    tiles.current?.remove();
    const c = CAMADAS[camada];
    tiles.current = L.tileLayer(c.url, { attribution: c.attr, maxZoom: c.maxZoom }).addTo(m);
    if (m.getZoom() > c.maxZoom) m.setZoom(c.maxZoom);
    try { localStorage.setItem("pc-camada", camada); } catch { /* ignore */ }
  }, [camada]);

  return (
    <div className="mapa-wrap" style={{ height: altura }}>
      <div ref={div} className="mapa" />
      <div className="mapa-camadas">
        {(Object.keys(CAMADAS) as Camada[]).map((k) => (
          <button key={k} className={k === camada ? "ativa" : ""} onClick={() => setCamada(k)}>
            {CAMADAS[k].nome}
          </button>
        ))}
      </div>
    </div>
  );
}
