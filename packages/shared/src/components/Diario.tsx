// Diário do pet: visitas com check-in/out, checklist, relato, fotos e trajeto.
import { useEffect, useState } from "react";
import { supabase } from "../supabase";
import { CHECKLIST, dataHora, distancia, hora } from "../format";
import { RastreioAoVivo } from "./RastreioAoVivo";
import type { ModoGps } from "../gps";

export type Visita = {
  id: string; agendamento_id: string; check_in: string; check_out: string | null;
  modo_gps: ModoGps; checklist: Record<string, boolean>; relato: string | null; distancia_m: number | null;
};
type Midia = { id: string; visita_id: string; caminho: string; legenda: string | null; created_at: string };

/** Foto do bucket privado "visitas" via link temporário */
export function FotoPrivada({ caminho, alt = "" }: { caminho: string; alt?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    supabase.storage.from("visitas").createSignedUrl(caminho, 3600).then(({ data }) => setUrl(data?.signedUrl ?? null));
  }, [caminho]);
  if (!url) return <div className="foto-ph" />;
  return <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={alt} className="foto" loading="lazy" /></a>;
}

export function useVisitas(agendamentoId: string) {
  const [visitas, setVisitas] = useState<Visita[]>([]);
  const [midias, setMidias] = useState<Midia[]>([]);

  useEffect(() => {
    let vivo = true;
    async function carregar() {
      const { data: v } = await supabase.from("visitas").select("*").eq("agendamento_id", agendamentoId).order("check_in", { ascending: false });
      if (!vivo) return;
      setVisitas((v as Visita[]) ?? []);
      const ids = (v ?? []).map((x: any) => x.id);
      if (ids.length) {
        const { data: m } = await supabase.from("midias").select("*").in("visita_id", ids).order("created_at");
        if (vivo) setMidias((m as Midia[]) ?? []);
      }
    }
    carregar();
    const canal = supabase.channel(`diario-${agendamentoId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "visitas", filter: `agendamento_id=eq.${agendamentoId}` }, carregar)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "midias" }, carregar)
      .subscribe();
    return () => { vivo = false; supabase.removeChannel(canal); };
  }, [agendamentoId]);

  return { visitas, midias };
}

export function Diario({ agendamentoId, mostrarMapaAoVivo = true }: { agendamentoId: string; mostrarMapaAoVivo?: boolean }) {
  const { visitas, midias } = useVisitas(agendamentoId);
  const [aberta, setAberta] = useState<string | null>(null);

  if (!visitas.length) return <p className="muted">O diário aparece aqui assim que a cuidadora fizer o check-in.</p>;

  return (
    <div className="diario">
      {visitas.map((v) => {
        const fotos = midias.filter((m) => m.visita_id === v.id);
        const aoVivo = !v.check_out;
        const verMapa = (aoVivo && mostrarMapaAoVivo) || aberta === v.id;
        return (
          <div key={v.id} className="card visita">
            <div className="visita-cab">
              <div>
                <b>{dataHora(v.check_in)}</b>
                <span className="muted"> · check-in {hora(v.check_in)}{v.check_out ? ` · check-out ${hora(v.check_out)}` : ""}</span>
              </div>
              {aoVivo ? <span className="badge verde pulsar">Em andamento</span>
                : v.distancia_m ? <span className="badge azul">{distancia(v.distancia_m)}</span> : null}
            </div>

            {verMapa && <RastreioAoVivo visitaId={v.id} modo={v.modo_gps} aoVivo={aoVivo} />}
            {!aoVivo && (
              <button className="btn sec pequeno" onClick={() => setAberta(aberta === v.id ? null : v.id)}>
                {aberta === v.id ? "Ocultar mapa" : "🗺️ Ver trajeto e gráfico"}
              </button>
            )}

            {Object.keys(v.checklist ?? {}).length > 0 && (
              <div className="checks">
                {CHECKLIST.filter((c) => c.chave in v.checklist).map((c) => (
                  <span key={c.chave} className={`chip ${v.checklist[c.chave] ? "sim" : "nao"}`}>
                    {v.checklist[c.chave] ? "✔" : "✖"} {c.texto}
                  </span>
                ))}
              </div>
            )}
            {v.relato && <p className="relato">“{v.relato}”</p>}
            {fotos.length > 0 && (
              <div className="galeria">{fotos.map((f) => <FotoPrivada key={f.id} caminho={f.caminho} alt={f.legenda ?? ""} />)}</div>
            )}
          </div>
        );
      })}
    </div>
  );
}
