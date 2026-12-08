// Mapa "Online agora": cuidadoras que ligaram o botão online perto do tutor.
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import L from "leaflet";
import { supabase, Avatar, MapaBase, iconeFoto, iconeBolinha, CATEGORIAS } from "@petcadernex/shared";
import { useLocalizacao } from "../localizacao";

type On = { id: string; nome: string; foto_url: string | null; nota_media: number; lat: number; lng: number; distancia_km: number; visto_ha_seg: number; categorias: string[] };

export default function Online() {
  const nav = useNavigate();
  const { local, erro, atualizar } = useLocalizacao();
  const [raio, setRaio] = useState(10);
  const [lista, setLista] = useState<On[]>([]);
  const [atualizado, setAtualizado] = useState<Date | null>(null);
  const grupo = useRef<L.LayerGroup | null>(null);
  const circulo = useRef<L.Circle | null>(null);

  useEffect(() => {
    if (!local) return;
    let vivo = true;
    async function carregar() {
      const { data } = await supabase.rpc("cuidadoras_online_proximas", { p_lat: local!.lat, p_lng: local!.lng, p_raio_km: raio });
      if (!vivo) return;
      setLista((data as On[]) ?? []);
      setAtualizado(new Date());
    }
    carregar();
    const t = setInterval(carregar, 20_000); // atualiza a cada 20 s
    return () => { vivo = false; clearInterval(t); };
  }, [local, raio]);

  useEffect(() => {
    circulo.current?.setRadius(raio * 1000);
    const g = grupo.current; if (!g) return;
    g.clearLayers();
    lista.forEach((c) => {
      L.marker([c.lat, c.lng], { icon: iconeFoto(c.foto_url, true) })
        .bindPopup(`<b>${c.nome}</b><br>${(c.categorias ?? []).map((k) => CATEGORIAS[k]).join(" · ")}<br>⭐ ${Number(c.nota_media).toFixed(1)} · ${c.distancia_km} km<br><a href="/cuidadora/${c.id}">Chamar esta cuidadora</a>`)
        .addTo(g);
    });
  }, [lista, raio]);

  return (
    <>
      <h1>📍 Pet sitters e dog walkers online</h1>
      {erro && <p className="aviso erro">{erro} <button className="link" onClick={atualizar}>Tentar de novo</button></p>}
      {local && (
        <MapaBase centro={[local.lat, local.lng]} zoom={13} altura="52dvh" meuGps={local.origem === "gps"} aoCriar={(m) => {
          if (local.origem !== "gps") L.marker([local.lat, local.lng], { icon: iconeBolinha("#1E5BB8", 22) }).addTo(m).bindTooltip("Seu endereço");
          circulo.current = L.circle([local.lat, local.lng], { radius: raio * 1000, color: "#1E5BB8", weight: 1, fillOpacity: 0.05 }).addTo(m);
          grupo.current = L.layerGroup().addTo(m);
          setLista((x) => [...x]);
          return () => { grupo.current = null; circulo.current = null; };
        }} />
      )}
      <div className="card">
        <label>Raio de busca: <b>{raio} km</b>
          <input type="range" min={2} max={30} value={raio} onChange={(e) => setRaio(+e.target.value)} style={{ width: "100%" }} />
        </label>
        <p className="muted pequeno">{lista.length} online · atualizado {atualizado?.toLocaleTimeString("pt-BR") ?? "..."} · a posição no mapa é aproximada (~300 m) para proteger as cuidadoras.</p>
      </div>
      {lista.length === 0 && local && <div className="card vazio"><div className="ic">😴</div><p>Ninguém online perto de você agora. Use a busca para agendar com antecedência.</p></div>}
      {lista.map((c) => (
        <div key={c.id} className="card item clicavel" onClick={() => nav(`/cuidadora/${c.id}`)}>
          <Avatar url={c.foto_url} nome={c.nome} />
          <div className="info"><b>{c.nome} <span className="badge verde">● online</span></b>
            <span className="pequeno"><span className="estrela">★</span> {Number(c.nota_media).toFixed(1)} · {c.distancia_km} km de você · {c.categorias?.map((k) => CATEGORIAS[k]).join(" · ")}</span></div>
          <button className="btn pequeno">Chamar</button>
        </div>
      ))}
    </>
  );
}
