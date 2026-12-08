// Acompanhamento do cão no mapa: trajeto ao vivo, estatísticas e gráfico.
import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import { MapaBase, iconeBolinha } from "./Mapa";
import { GraficoGPS } from "./GraficoGPS";
import { calcular, escutarRastreio, MODOS_GPS, type ModoGps, type Ponto, type PontoSerie } from "../gps";
import { distancia, duracao } from "../format";

export function RastreioAoVivo({ visitaId, modo = "padrao", aoVivo = true, centroInicial, meuGps = false }: {
  visitaId: string; modo?: ModoGps; aoVivo?: boolean; centroInicial?: [number, number]; meuGps?: boolean;
}) {
  const [pontos, setPontos] = useState<Ponto[]>([]);
  const [seguir, setSeguir] = useState(true);
  const mapa = useRef<L.Map | null>(null);
  const camadas = useRef<{ linha?: L.Polyline; inicio?: L.Marker; atual?: L.Marker; precisao?: L.Circle; hover?: L.Marker }>({});

  useEffect(() => escutarRastreio(visitaId, setPontos), [visitaId]);

  const est = useMemo(() => calcular(pontos, MODOS_GPS[modo].precisaoMaxM), [pontos, modo]);
  const ultimo = est.serie[est.serie.length - 1];
  const ultimoBruto = pontos[pontos.length - 1];

  // Atualiza desenho no mapa
  useEffect(() => {
    const m = mapa.current;
    if (!m || !est.serie.length) return;
    const latlngs = est.serie.map((p) => [p.lat, p.lng] as [number, number]);
    const c = camadas.current;
    if (!c.linha) c.linha = L.polyline(latlngs, { color: "#1E5BB8", weight: 5, opacity: 0.9 }).addTo(m);
    else c.linha.setLatLngs(latlngs);
    if (!c.inicio) c.inicio = L.marker(latlngs[0], { icon: iconeBolinha("#16a34a", 16) }).addTo(m).bindTooltip("Início");
    const pos = latlngs[latlngs.length - 1];
    if (!c.atual) c.atual = L.marker(pos, { icon: iconeBolinha("#1E5BB8", 26, "🐕"), zIndexOffset: 1000 }).addTo(m);
    else c.atual.setLatLng(pos);
    const prec = ultimoBruto?.precisao_m ?? 0;
    if (!c.precisao) c.precisao = L.circle(pos, { radius: prec, color: "#3A8DDE", weight: 1, fillOpacity: 0.12 }).addTo(m);
    else { c.precisao.setLatLng(pos); c.precisao.setRadius(prec); }

    if (seguir) {
      if (est.serie.length < 3) m.setView(pos, 17);
      else m.fitBounds(c.linha.getBounds(), { padding: [30, 30], maxZoom: 18 });
    }
  }, [est, seguir, ultimoBruto]);

  function apontar(p: PontoSerie | null) {
    const m = mapa.current; if (!m) return;
    const c = camadas.current;
    if (!p) { c.hover?.remove(); c.hover = undefined; return; }
    if (!c.hover) c.hover = L.marker([p.lat, p.lng], { icon: iconeBolinha("#F59E0B", 14) }).addTo(m);
    else c.hover.setLatLng([p.lat, p.lng]);
  }

  const centro: [number, number] = ultimo ? [ultimo.lat, ultimo.lng] : centroInicial ?? [-23.55, -46.63];

  return (
    <div className="rastreio">
      <div className="rastreio-topo">
        <span className={`badge ${aoVivo && !est.parado ? "verde pulsar" : "cinza"}`}>
          {aoVivo ? (est.pontosValidos === 0 ? "Aguardando GPS..." : est.parado ? "Sem sinal recente" : "● Ao vivo") : "Trajeto do passeio"}
        </span>
        <span className="badge azul">{MODOS_GPS[modo].nome}</span>
        <label className="seguir"><input type="checkbox" checked={seguir} onChange={(e) => setSeguir(e.target.checked)} /> Seguir</label>
      </div>

      <MapaBase centro={centro} zoom={16} altura={340} meuGps={meuGps} endereco={meuGps ? null : ultimo ? [ultimo.lat, ultimo.lng] : null} aoCriar={(m) => { mapa.current = m; camadas.current = {}; m.on("dragstart", () => setSeguir(false)); }} />

      <div className="stats">
        <div><b>{distancia(est.distanciaM)}</b><span>Distância</span></div>
        <div><b>{duracao(est.duracaoSeg)}</b><span>Tempo</span></div>
        <div><b>{est.velMediaKmh.toFixed(1).replace(".", ",")}</b><span>km/h média</span></div>
        <div><b>{ultimo?.velKmh != null ? ultimo.velKmh.toFixed(1).replace(".", ",") : "–"}</b><span>km/h agora</span></div>
        <div><b>{est.altMax != null ? `${Math.round(ultimo?.alt ?? est.altMax)} m` : "–"}</b><span>Altitude</span></div>
        <div><b>↑{Math.round(est.subidaM)} ↓{Math.round(est.descidaM)}</b><span>Subida/descida (m)</span></div>
        <div><b>{est.velMaxKmh.toFixed(1).replace(".", ",")}</b><span>km/h máx.</span></div>
        <div><b>{ultimoBruto?.precisao_m != null ? `±${Math.round(ultimoBruto.precisao_m)} m` : "–"}</b><span>Precisão</span></div>
      </div>

      <GraficoGPS serie={est.serie} aoApontar={apontar} />
    </div>
  );
}
