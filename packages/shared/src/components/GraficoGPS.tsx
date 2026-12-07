// Gráfico do passeio: perfil de altitude (área) + velocidade (linha),
// eixo por distância ou por tempo, com toque/mouse para ver cada ponto.
import { useMemo, useRef, useState, type PointerEvent } from "react";
import type { PontoSerie } from "../gps";
import { duracao } from "../format";

const W = 640, H = 240, M = { t: 16, r: 46, b: 30, l: 46 };
const IW = W - M.l - M.r, IH = H - M.t - M.b;

function escala(min: number, max: number, passos = 4) {
  if (min === max) { min -= 1; max += 1; }
  const bruto = (max - min) / passos;
  const mag = Math.pow(10, Math.floor(Math.log10(bruto)));
  const passo = [1, 2, 2.5, 5, 10].map((f) => f * mag).find((p) => p >= bruto) ?? bruto;
  const lo = Math.floor(min / passo) * passo, hi = Math.ceil(max / passo) * passo;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + passo / 2; v += passo) ticks.push(+v.toFixed(6));
  return { lo, hi, ticks };
}

export function GraficoGPS({ serie, aoApontar }: { serie: PontoSerie[]; aoApontar?: (p: PontoSerie | null) => void }) {
  const [eixo, setEixo] = useState<"dist" | "tempo">("dist");
  const [mostrar, setMostrar] = useState({ alt: true, vel: true });
  const [sel, setSel] = useState<number | null>(null);
  const svg = useRef<SVGSVGElement>(null);

  const temAlt = serie.some((p) => p.alt != null);
  const temVel = serie.some((p) => p.velKmh != null);

  const g = useMemo(() => {
    if (serie.length < 2) return null;
    const xv = (p: PontoSerie) => (eixo === "dist" ? p.distM : p.seg);
    const xMax = Math.max(1, xv(serie[serie.length - 1]));
    const X = (p: PontoSerie) => M.l + (xv(p) / xMax) * IW;

    const alts = serie.map((p) => p.alt).filter((v): v is number => v != null);
    const ea = alts.length ? escala(Math.min(...alts), Math.max(...alts)) : null;
    const YA = (v: number) => M.t + IH - ((v - ea!.lo) / (ea!.hi - ea!.lo)) * IH;

    const vels = serie.map((p) => p.velKmh).filter((v): v is number => v != null);
    const ev = vels.length ? escala(0, Math.max(4, ...vels)) : null;
    const YV = (v: number) => M.t + IH - ((v - ev!.lo) / (ev!.hi - ev!.lo)) * IH;

    let linhaAlt = "", areaAlt = "";
    if (ea) {
      const pts = serie.filter((p) => p.alt != null).map((p) => `${X(p).toFixed(1)},${YA(p.alt!).toFixed(1)}`);
      linhaAlt = "M" + pts.join("L");
      const pAlt = serie.filter((p) => p.alt != null);
      areaAlt = `${linhaAlt}L${X(pAlt[pAlt.length - 1]).toFixed(1)},${M.t + IH}L${X(pAlt[0]).toFixed(1)},${M.t + IH}Z`;
    }
    const linhaVel = ev ? "M" + serie.filter((p) => p.velKmh != null)
      .map((p) => `${X(p).toFixed(1)},${YV(p.velKmh!).toFixed(1)}`).join("L") : "";

    const ex = escala(0, xMax / (eixo === "dist" ? 1000 : 60), 5); // km ou minutos
    let iMax = -1, iMin = -1;
    serie.forEach((p, i) => {
      if (p.alt == null) return;
      if (iMax < 0 || p.alt > serie[iMax].alt!) iMax = i;
      if (iMin < 0 || p.alt < serie[iMin].alt!) iMin = i;
    });
    return { X, YA, YV, ea, ev, ex, xMax, linhaAlt, areaAlt, linhaVel, iMax, iMin };
  }, [serie, eixo]);

  if (!g) return <div className="grafico-vazio">O gráfico aparece quando o passeio tiver alguns pontos de GPS.</div>;

  function mover(e: PointerEvent<SVGSVGElement>) {
    const r = svg.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    let melhor = 0, dMin = Infinity;
    serie.forEach((p, i) => { const d = Math.abs(g!.X(p) - x); if (d < dMin) { dMin = d; melhor = i; } });
    setSel(melhor);
    aoApontar?.(serie[melhor]);
  }
  function sair() { setSel(null); aoApontar?.(null); }

  const p = sel != null ? serie[sel] : null;
  const px = p ? g.X(p) : 0;
  const caixaEsq = px > W / 2;

  return (
    <div className="grafico">
      <div className="grafico-ctrl">
        <div className="seg">
          <button className={eixo === "dist" ? "ativa" : ""} onClick={() => setEixo("dist")}>Distância</button>
          <button className={eixo === "tempo" ? "ativa" : ""} onClick={() => setEixo("tempo")}>Tempo</button>
        </div>
        <div className="legenda">
          {temAlt && <label><input type="checkbox" checked={mostrar.alt} onChange={(e) => setMostrar({ ...mostrar, alt: e.target.checked })} /><i className="lg-alt" />Altitude</label>}
          {temVel && <label><input type="checkbox" checked={mostrar.vel} onChange={(e) => setMostrar({ ...mostrar, vel: e.target.checked })} /><i className="lg-vel" />Velocidade</label>}
        </div>
      </div>

      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className="grafico-svg"
        onPointerMove={mover} onPointerDown={mover} onPointerLeave={sair} role="img"
        aria-label="Gráfico de altitude e velocidade do passeio">
        <defs>
          <linearGradient id="gAlt" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1E5BB8" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#1E5BB8" stopOpacity="0.04" />
          </linearGradient>
        </defs>

        {/* grade e eixo Y da altitude (esquerda) */}
        {((g.ea ?? g.ev)?.ticks ?? []).map((t, i, arr) => {
          const y = M.t + IH - (i / (arr.length - 1)) * IH;
          return <line key={i} x1={M.l} x2={W - M.r} y1={y} y2={y} className="grade" />;
        })}
        {g.ea && mostrar.alt && g.ea.ticks.map((t) => (
          <text key={"a" + t} x={M.l - 6} y={g.YA(t) + 4} className="eixo" textAnchor="end">{Math.round(t)}</text>
        ))}
        {g.ev && mostrar.vel && g.ev.ticks.map((t) => (
          <text key={"v" + t} x={W - M.r + 6} y={g.YV(t) + 4} className="eixo eixo-vel">{t}</text>
        ))}
        {g.ea && mostrar.alt && <text x={M.l - 6} y={10} className="eixo" textAnchor="end">m</text>}
        {g.ev && mostrar.vel && <text x={W - M.r + 6} y={10} className="eixo eixo-vel">km/h</text>}

        {/* eixo X */}
        {g.ex.ticks.filter((t) => t * (eixo === "dist" ? 1000 : 60) <= g.xMax + 1e-6).map((t) => {
          const x = M.l + ((t * (eixo === "dist" ? 1000 : 60)) / g.xMax) * IW;
          return <text key={"x" + t} x={x} y={H - 8} className="eixo" textAnchor="middle">
            {eixo === "dist" ? `${String(t).replace(".", ",")} km` : `${t} min`}
          </text>;
        })}

        {g.ea && mostrar.alt && <>
          <path d={g.areaAlt} fill="url(#gAlt)" />
          <path d={g.linhaAlt} className="linha-alt" />
          {g.iMax >= 0 && <g>
            <circle cx={g.X(serie[g.iMax])} cy={g.YA(serie[g.iMax].alt!)} r={3.5} className="pt-alt" />
            <text x={g.X(serie[g.iMax])} y={g.YA(serie[g.iMax].alt!) - 7} className="rotulo" textAnchor="middle">▲ {Math.round(serie[g.iMax].alt!)} m</text>
          </g>}
          {g.iMin >= 0 && g.iMin !== g.iMax && <g>
            <circle cx={g.X(serie[g.iMin])} cy={g.YA(serie[g.iMin].alt!)} r={3.5} className="pt-alt" />
            <text x={g.X(serie[g.iMin])} y={g.YA(serie[g.iMin].alt!) + 15} className="rotulo" textAnchor="middle">▼ {Math.round(serie[g.iMin].alt!)} m</text>
          </g>}
        </>}
        {g.ev && mostrar.vel && <path d={g.linhaVel} className="linha-vel" />}

        {/* cursor */}
        {p && <g>
          <line x1={px} x2={px} y1={M.t} y2={M.t + IH} className="cursor" />
          {p.alt != null && mostrar.alt && g.ea && <circle cx={px} cy={g.YA(p.alt)} r={5} className="pt-alt" />}
          {p.velKmh != null && mostrar.vel && g.ev && <circle cx={px} cy={g.YV(p.velKmh)} r={5} className="pt-vel" />}
          <g transform={`translate(${caixaEsq ? px - 138 : px + 8},${M.t + 2})`}>
            <rect width={130} height={70} rx={8} className="tip" />
            <text x={10} y={18} className="tip-t">{(p.distM / 1000).toFixed(2).replace(".", ",")} km · {duracao(p.seg)}</text>
            <text x={10} y={36} className="tip-t">Altitude: {p.alt != null ? `${Math.round(p.alt)} m` : "–"}</text>
            <text x={10} y={54} className="tip-t">Velocidade: {p.velKmh != null ? `${p.velKmh.toFixed(1).replace(".", ",")} km/h` : "–"}</text>
          </g>
        </g>}
      </svg>
      <p className="muted pequeno">Toque no gráfico para ver o ponto no mapa.</p>
    </div>
  );
}
