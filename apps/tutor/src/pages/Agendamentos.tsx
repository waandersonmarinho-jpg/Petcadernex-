import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase, useAuth, Avatar, StatusBadge, dataHora, reais, TIPOS_SERVICO, Carregando } from "@petcadernex/shared";

export default function Agendamentos() {
  const { perfil } = useAuth();
  const nav = useNavigate();
  const [aba, setAba] = useState<"ativos" | "historico">("ativos");
  const [lista, setLista] = useState<any[] | null>(null);

  useEffect(() => {
    if (!perfil) return;
    const ativos = ["pendente", "aceito", "pago", "em_andamento"];
    let q = supabase.from("agendamentos").select("*, cuidadora:profiles!agendamentos_cuidadora_id_fkey(nome, foto_url)").eq("tutor_id", perfil.id);
    q = aba === "ativos" ? q.in("status", ativos).order("inicio") : q.not("status", "in", `(${ativos.join(",")})`).order("inicio", { ascending: false });
    q.limit(100).then(({ data }) => setLista(data ?? []));
  }, [perfil, aba]);

  return (
    <>
      <h1>Meus agendamentos</h1>
      <div className="abas">
        <button className={aba === "ativos" ? "ativa" : ""} onClick={() => setAba("ativos")}>Ativos</button>
        <button className={aba === "historico" ? "ativa" : ""} onClick={() => setAba("historico")}>Histórico</button>
      </div>
      {!lista && <Carregando />}
      {lista?.length === 0 && <div className="card vazio"><div className="ic">📅</div><p>Nada por aqui.</p></div>}
      {lista?.map((a) => (
        <div key={a.id} className="card item clicavel" onClick={() => nav(`/agendamentos/${a.id}`)}>
          <Avatar url={a.cuidadora?.foto_url} nome={a.cuidadora?.nome} tam={44} />
          <div className="info">
            <b>{TIPOS_SERVICO[a.tipo_servico]} · {a.cuidadora?.nome}</b>
            <span className="muted pequeno">{dataHora(a.inicio)} · {reais(a.valor_centavos)}</span>
          </div>
          <StatusBadge status={a.status} />
        </div>
      ))}
    </>
  );
}
