import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase, useAuth, Avatar, StatusBadge, dataHora, TIPOS_SERVICO, Carregando, Carrossel, AtivarNotificacoes } from "@petcadernex/shared";

export default function Inicio() {
  const { perfil } = useAuth();
  const nav = useNavigate();
  const [pets, setPets] = useState<any[] | null>(null);
  const [ags, setAgs] = useState<any[]>([]);

  useEffect(() => {
    if (!perfil) return;
    supabase.from("pets").select("*").eq("tutor_id", perfil.id).order("created_at").then(({ data }) => setPets(data ?? []));
    supabase.from("agendamentos").select("*, cuidadora:profiles!agendamentos_cuidadora_id_fkey(nome, foto_url)")
      .eq("tutor_id", perfil.id).in("status", ["pendente", "aceito", "pago", "em_andamento"])
      .order("inicio").limit(5).then(({ data }) => setAgs(data ?? []));
  }, [perfil]);

  if (!pets) return <Carregando />;
  const emAndamento = ags.find((a) => a.status === "em_andamento");

  return (
    <>
      <h1>Olá, {perfil?.nome?.split(" ")[0] || "tutor"} 👋</h1>
      <Link to="/buscar" className="banner-link">
        <Carrossel altura={emAndamento ? 150 : 170} legendas={["Dog walkers perto de você", "Seu cão em boas mãos 🐾", "Acompanhe o passeio ao vivo", "Profissionais verificados", "Pague com Pix"]} />
      </Link>

      {emAndamento && (
        <div className="card clicavel" style={{ borderColor: "var(--azul)", borderWidth: 2 }} onClick={() => nav(`/agendamentos/${emAndamento.id}`)}>
          <span className="badge verde pulsar">● Ao vivo</span>
          <h2 style={{ marginTop: 8 }}>{TIPOS_SERVICO[emAndamento.tipo_servico]} em andamento</h2>
          <p className="muted">Toque para acompanhar no mapa com {emAndamento.cuidadora?.nome}.</p>
        </div>
      )}

      <AtivarNotificacoes app="tutor" texto="Saiba na hora quando o profissional aceitar, quando o Pix confirmar e quando o passeio começar." />

      <div className="secao">Meus cães</div>
      {pets.length === 0 && (
        <div className="card vazio"><div className="ic">🐶</div><p>Cadastre seu primeiro cão para começar.</p></div>
      )}
      {pets.map((p) => (
        <Link key={p.id} to={`/pets/${p.id}`} className="card item" style={{ textDecoration: "none", color: "inherit" }}>
          <Avatar url={p.foto_url} nome={p.nome} />
          <div className="info"><b>{p.nome}</b><span className="muted pequeno">{[p.raca, p.porte].filter(Boolean).join(" · ")}</span></div>
          <span className="muted">›</span>
        </Link>
      ))}
      <Link to="/pets/novo" className="btn sec">+ Cadastrar cão</Link>

      <div className="secao">Próximos agendamentos</div>
      {ags.length === 0 && <p className="muted">Nenhum agendamento. <Link to="/buscar">Encontre uma cuidadora</Link>.</p>}
      {ags.map((a) => (
        <div key={a.id} className="card item clicavel" onClick={() => nav(`/agendamentos/${a.id}`)}>
          <Avatar url={a.cuidadora?.foto_url} nome={a.cuidadora?.nome} tam={42} />
          <div className="info">
            <b>{TIPOS_SERVICO[a.tipo_servico]} · {a.cuidadora?.nome}</b>
            <span className="muted pequeno">{dataHora(a.inicio)}</span>
          </div>
          <StatusBadge status={a.status} />
        </div>
      ))}

      <Link to="/online" className="btn">📍 Pet sitters e dog walkers online agora</Link>
    </>
  );
}
