import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import L from "leaflet";
import { supabase, Avatar, MapaBase, iconeFoto, iconeBolinha, reais, TIPOS_SERVICO, CATEGORIAS, Carregando } from "@petcadernex/shared";
import { useLocalizacao } from "../localizacao";

type Resultado = {
  id: string; nome: string; foto_url: string | null; bio: string; bairro: string; cidade: string;
  nota_media: number; total_avaliacoes: number; distancia_km: number; preco_a_partir: number;
  tipos: string[]; online: boolean; lat_aprox: number; lng_aprox: number; categorias: string[]; tem_cnpj: boolean;
};

export default function Buscar() {
  const nav = useNavigate();
  const { local, erro, atualizar } = useLocalizacao();
  const [dataSel, setDataSel] = useState("");
  const [tipo, setTipo] = useState("");
  const [categoria, setCategoria] = useState("");
  const [lista, setLista] = useState<Resultado[] | null>(null);
  const [verMapa, setVerMapa] = useState(false);
  const marcadores = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!local) return;
    setLista(null);
    supabase.rpc("buscar_cuidadoras", { p_lat: local.lat, p_lng: local.lng, p_data: dataSel || null, p_tipo: tipo || null, p_categoria: categoria || null })
      .then(({ data, error }) => { if (error) console.error(error); setLista((data as Resultado[]) ?? []); });
  }, [local, dataSel, tipo, categoria]);

  useEffect(() => {
    const g = marcadores.current; if (!g || !lista) return;
    g.clearLayers();
    lista.forEach((c) => {
      L.marker([c.lat_aprox, c.lng_aprox], { icon: iconeFoto(c.foto_url, c.online) })
        .bindPopup(`<b>${c.nome}</b><br>⭐ ${Number(c.nota_media).toFixed(1)} · ${c.distancia_km} km<br>a partir de ${reais(c.preco_a_partir)}<br><a href="/cuidadora/${c.id}">Ver perfil</a>`)
        .addTo(g);
    });
  }, [lista, verMapa]);

  return (
    <>
      <h1>Profissionais na sua região</h1>
      <div className="seg">
        <button className={categoria === "" ? "ativa" : ""} onClick={() => setCategoria("")}>Todos</button>
        <button className={categoria === "pet_sitter" ? "ativa" : ""} onClick={() => setCategoria("pet_sitter")}>{CATEGORIAS.pet_sitter}</button>
        <button className={categoria === "dog_walker" ? "ativa" : ""} onClick={() => { setCategoria("dog_walker"); setTipo("passeio"); }}>{CATEGORIAS.dog_walker}</button>
      </div>
      <div className="card">
        <div className="grid2">
          <label>Data<input className="input" type="date" value={dataSel} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setDataSel(e.target.value)} /></label>
          <label>Serviço<select className="input" value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="">Todos</option>
            {Object.entries(TIPOS_SERVICO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select></label>
        </div>
        <div className="linha entre">
          <span className="muted pequeno">{local ? (local.origem === "gps" ? "📍 Usando seu GPS" : "🏠 Usando seu endereço") : "Localizando..."}</span>
          <button className="btn sec pequeno" onClick={atualizar}>Atualizar local</button>
        </div>
      </div>

      {erro && <p className="aviso erro">{erro}</p>}

      <div className="seg">
        <button className={!verMapa ? "ativa" : ""} onClick={() => setVerMapa(false)}>Lista</button>
        <button className={verMapa ? "ativa" : ""} onClick={() => setVerMapa(true)}>Mapa</button>
      </div>

      {verMapa && local && (
        <MapaBase centro={[local.lat, local.lng]} zoom={13} altura={380} meuGps={local.origem === "gps"} aoCriar={(m) => {
          if (local.origem !== "gps") L.marker([local.lat, local.lng], { icon: iconeBolinha("#1E5BB8", 20) }).addTo(m).bindTooltip("Seu endereço");
          marcadores.current = L.layerGroup().addTo(m);
          setLista((x) => (x ? [...x] : x)); // redesenha os marcadores
          return () => { marcadores.current = null; };
        }} />
      )}

      {local && !lista && <Carregando />}
      {lista && lista.length === 0 && (
        <div className="card vazio"><div className="ic">🐾</div>
          <p>Nenhuma cuidadora atende sua região {dataSel ? "nessa data" : "ainda"}.</p>
          <p className="pequeno">Tente outra data ou outro serviço.</p></div>
      )}
      {lista?.map((c) => (
        <div key={c.id} className="card item clicavel" onClick={() => nav(`/cuidadora/${c.id}`)}>
          <Avatar url={c.foto_url} nome={c.nome} tam={56} />
          <div className="info">
            <b>{c.nome} {c.online && <span className="badge verde">● online</span>}</b>
            <span className="pequeno"><span className="estrela">★</span> {Number(c.nota_media).toFixed(1)} ({c.total_avaliacoes}) · {c.distancia_km} km · {c.bairro}</span>
            <div>{c.categorias?.map((k) => <span key={k} className="badge azul" style={{ marginRight: 4 }}>{CATEGORIAS[k]}</span>)}{c.tem_cnpj && <span className="badge verde">Empresa (CNPJ)</span>}</div>
            <div>{c.tipos?.map((t) => <span key={t} className="chip">{TIPOS_SERVICO[t]}</span>)}</div>
          </div>
          <div style={{ textAlign: "right" }}><span className="muted pequeno">a partir de</span><div className="preco">{reais(c.preco_a_partir)}</div></div>
        </div>
      ))}
    </>
  );
}
