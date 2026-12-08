import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase, useAuth, Avatar, StatusBadge, dataHora, reais, TIPOS_SERVICO, erroMsg, Carrossel, latir, pararAlerta, somAtivo, definirSom, AtivarNotificacoes, NotaCliente, buscarReputacao } from "@petcadernex/shared";
import { useOnline } from "../gpsEnvio";

export default function Inicio() {
  const { perfil } = useAuth();
  const nav = useNavigate();
  const { online, setOnline, erro } = useOnline(perfil?.id);
  const [cad, setCad] = useState<any>(null);
  const [pedidos, setPedidos] = useState<any[]>([]);
  const [proximos, setProximos] = useState<any[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [reps, setReps] = useState<Record<string, any>>({});

  async function carregar() {
    if (!perfil) return;
    const sel = "*, tutor:profiles!agendamentos_tutor_id_fkey(nome, foto_url)";
    const [{ data: c }, { data: p }, { data: x }] = await Promise.all([
      supabase.from("cuidadoras").select("*").eq("profile_id", perfil.id).single(),
      supabase.from("agendamentos").select(sel).eq("cuidadora_id", perfil.id).eq("status", "pendente").order("inicio"),
      supabase.from("agendamentos").select(sel).eq("cuidadora_id", perfil.id).in("status", ["aceito", "pago", "em_andamento"]).order("inicio").limit(10),
    ]);
    setCad(c); setPedidos(p ?? []); setProximos(x ?? []);
    setReps(await buscarReputacao([...(p ?? []), ...(x ?? [])].map((a: any) => a.tutor_id)));
  }

  useEffect(() => {
    carregar();
    if (!perfil) return;
    // novos pedidos chegam em tempo real
    const canal = supabase.channel("pedidos")
      .on("postgres_changes", { event: "*", schema: "public", table: "agendamentos", filter: `cuidadora_id=eq.${perfil.id}` }, () => {
        carregar();
      }).subscribe();
    return () => { supabase.removeChannel(canal); };
  }, [perfil]); // eslint-disable-line react-hooks/exhaustive-deps

  const [som, setSom] = useState(somAtivo());

  async function responder(id: string, aceitar: boolean) {
    pararAlerta();
    const { error } = await supabase.rpc("responder_agendamento", { p_id: id, p_aceitar: aceitar });
    if (error) setMsg(erroMsg(error)); else carregar();
  }

  return (
    <>
      <h1>Olá, {perfil?.nome?.split(" ")[0]} 🐾</h1>
      <Carrossel altura={150} legendas={["Fique online e receba chamados", "Passeie com vários cães", "Passeios com GPS profissional", "Ficha completa de cada cão", "Repasse por Pix ao finalizar"]} />

      {cad && !cad.verificada && (
        <div className="aviso">📋 Seu perfil está em análise. Complete seu <Link to="/perfil">perfil, serviços e localização</Link> para aparecer nas buscas após a aprovação.</div>
      )}

      <div className="card online-toggle">
        <div>
          <b>{online ? "🟢 Você está online" : "⚪ Você está offline"}</b>
          <p className="muted pequeno">{online ? "Tutores próximos veem você no mapa e podem chamar agora." : "Fique online para receber chamados de tutores perto de você."}</p>
          {erro && <p className="pequeno" style={{ color: "var(--vermelho)" }}>{erro}</p>}
        </div>
        <label className="switch"><input type="checkbox" checked={online} onChange={(e) => setOnline(e.target.checked)} /><span /></label>
      </div>

      <AtivarNotificacoes app="pro" texto="Receba os pedidos novos no celular mesmo com o app fechado." />

      <div className="card online-toggle">
        <div>
          <b>🔊 Alerta de latido</b>
          <p className="muted pequeno">Quando chega um pedido, o app late "au-au" e vibra. Deixe o app aberto e o volume ligado.</p>
          <button className="btn sec pequeno" onClick={() => latir()}>🐕 Testar latido</button>
        </div>
        <label className="switch"><input type="checkbox" checked={som} onChange={(e) => { setSom(e.target.checked); definirSom(e.target.checked); }} /><span /></label>
      </div>

      {msg && <p className="aviso erro">{msg}</p>}

      <div className="secao">Novos pedidos {pedidos.length > 0 && <span className="badge amarelo">{pedidos.length}</span>}</div>
      {pedidos.length === 0 && <p className="muted">Nenhum pedido novo.</p>}
      {pedidos.map((a) => (
        <div key={a.id} className="card">
          <div className="item">
            <Avatar url={a.tutor?.foto_url} nome={a.tutor?.nome} tam={44} />
            <div className="info"><b>{a.tutor?.nome} <NotaCliente rep={reps[a.tutor_id]} /></b>
              <span className="muted pequeno">{TIPOS_SERVICO[a.tipo_servico]} · {a.pet_ids.length} cão(es) · {dataHora(a.inicio)}</span></div>
            <div style={{ textAlign: "right" }}><span className="muted pequeno">você recebe</span><div className="preco">{reais(a.repasse_centavos)}</div></div>
          </div>
          {a.observacoes && <p className="pequeno">📝 {a.observacoes}</p>}
          <div className="grid2">
            <button className="btn sec" onClick={() => responder(a.id, false)}>Recusar</button>
            <button className="btn verde" onClick={() => responder(a.id, true)}>Aceitar</button>
          </div>
        </div>
      ))}

      <div className="secao">Próximos atendimentos</div>
      {proximos.length === 0 && <p className="muted">Nada agendado.</p>}
      {proximos.map((a) => (
        <div key={a.id} className="card item clicavel" onClick={() => nav(`/atendimento/${a.id}`)}>
          <Avatar url={a.tutor?.foto_url} nome={a.tutor?.nome} tam={42} />
          <div className="info"><b>{TIPOS_SERVICO[a.tipo_servico]} · {a.tutor?.nome}</b><span className="muted pequeno">{dataHora(a.inicio)}</span></div>
          <StatusBadge status={a.status} />
        </div>
      ))}
    </>
  );
}
