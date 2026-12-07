import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase, useAuth, Avatar, StatusBadge, dataHora, data as fData, reais, TIPOS_SERVICO, DIAS, erroMsg } from "@petcadernex/shared";

export default function Agenda() {
  const { perfil } = useAuth();
  const nav = useNavigate();
  const [aba, setAba] = useState<"atend" | "horarios">("atend");
  const [lista, setLista] = useState<any[]>([]);
  const [disp, setDisp] = useState<any[]>([]);
  const [bloq, setBloq] = useState<any[]>([]);
  const [novo, setNovo] = useState({ dia_semana: 1, hora_inicio: "08:00", hora_fim: "18:00" });
  const [dataBloq, setDataBloq] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  async function carregar() {
    if (!perfil) return;
    const [a, d, b] = await Promise.all([
      supabase.from("agendamentos").select("*, tutor:profiles!agendamentos_tutor_id_fkey(nome, foto_url)")
        .eq("cuidadora_id", perfil.id).order("inicio", { ascending: false }).limit(100),
      supabase.from("disponibilidade").select("*").eq("cuidadora_id", perfil.id).order("dia_semana").order("hora_inicio"),
      supabase.from("bloqueios").select("*").eq("cuidadora_id", perfil.id).gte("data", new Date().toISOString().slice(0, 10)).order("data"),
    ]);
    setLista(a.data ?? []); setDisp(d.data ?? []); setBloq(b.data ?? []);
  }
  useEffect(() => { carregar(); }, [perfil]); // eslint-disable-line react-hooks/exhaustive-deps

  async function addHorario() {
    const { error } = await supabase.from("disponibilidade").insert({ ...novo, cuidadora_id: perfil!.id });
    if (error) setMsg(erroMsg(error)); else carregar();
  }
  async function addBloqueio() {
    if (!dataBloq) return;
    const { error } = await supabase.from("bloqueios").insert({ cuidadora_id: perfil!.id, data: dataBloq });
    if (error) setMsg(erroMsg(error)); else { setDataBloq(""); carregar(); }
  }
  const remover = async (tabela: string, id: string) => { await supabase.from(tabela).delete().eq("id", id); carregar(); };

  return (
    <>
      <h1>Agenda</h1>
      <div className="abas">
        <button className={aba === "atend" ? "ativa" : ""} onClick={() => setAba("atend")}>Atendimentos</button>
        <button className={aba === "horarios" ? "ativa" : ""} onClick={() => setAba("horarios")}>Meus horários</button>
      </div>
      {msg && <p className="aviso erro">{msg}</p>}

      {aba === "atend" && (lista.length === 0
        ? <div className="card vazio"><div className="ic">📅</div><p>Nenhum atendimento ainda.</p></div>
        : lista.map((a) => (
          <div key={a.id} className="card item clicavel" onClick={() => nav(`/atendimento/${a.id}`)}>
            <Avatar url={a.tutor?.foto_url} nome={a.tutor?.nome} tam={42} />
            <div className="info"><b>{TIPOS_SERVICO[a.tipo_servico]} · {a.tutor?.nome}</b>
              <span className="muted pequeno">{dataHora(a.inicio)} · você recebe {reais(a.repasse_centavos)}</span></div>
            <StatusBadge status={a.status} />
          </div>
        )))}

      {aba === "horarios" && (
        <>
          <div className="secao">Horários semanais</div>
          {disp.map((d) => (
            <div key={d.id} className="card item">
              <div className="info"><b>{DIAS[d.dia_semana]}</b><span className="muted">{d.hora_inicio.slice(0, 5)} às {d.hora_fim.slice(0, 5)}</span></div>
              <button className="btn perigo pequeno" onClick={() => remover("disponibilidade", d.id)}>✕</button>
            </div>
          ))}
          <div className="card">
            <div className="grid3">
              <label>Dia<select className="input" value={novo.dia_semana} onChange={(e) => setNovo({ ...novo, dia_semana: +e.target.value })}>
                {DIAS.map((d, i) => <option key={i} value={i}>{d}</option>)}</select></label>
              <label>Das<input className="input" type="time" value={novo.hora_inicio} onChange={(e) => setNovo({ ...novo, hora_inicio: e.target.value })} /></label>
              <label>Às<input className="input" type="time" value={novo.hora_fim} onChange={(e) => setNovo({ ...novo, hora_fim: e.target.value })} /></label>
            </div>
            <button className="btn sec" onClick={addHorario}>+ Adicionar horário</button>
          </div>

          <div className="secao">Dias bloqueados (folga, férias)</div>
          {bloq.map((b) => (
            <div key={b.id} className="card item"><div className="info"><b>{fData(b.data + "T12:00:00")}</b></div>
              <button className="btn perigo pequeno" onClick={() => remover("bloqueios", b.id)}>✕</button></div>
          ))}
          <div className="card linha">
            <input className="input" type="date" style={{ flex: 1 }} value={dataBloq} onChange={(e) => setDataBloq(e.target.value)} />
            <button className="btn sec pequeno" onClick={addBloqueio}>Bloquear</button>
          </div>
        </>
      )}
    </>
  );
}
