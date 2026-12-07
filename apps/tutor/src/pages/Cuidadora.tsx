// Perfil da cuidadora + "Chamar" (pedido de agendamento)
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase, useAuth, Cabecalho, Avatar, Carregando, reais, TIPOS_SERVICO, CATEGORIAS, DIAS, data as fData, erroMsg, useTaxas, calcularValores, ResumoValores } from "@petcadernex/shared";

function localISO(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export default function Cuidadora() {
  const { id } = useParams();
  const { perfil } = useAuth();
  const nav = useNavigate();
  const [c, setC] = useState<any>(null);
  const [pets, setPets] = useState<any[]>([]);
  const [servico, setServico] = useState<string>("");
  const [selPets, setSelPets] = useState<string[]>([]);
  const daqui30 = new Date(Date.now() + 30 * 60_000);
  const [inicio, setInicio] = useState(localISO(daqui30));
  const [fim, setFim] = useState(localISO(new Date(daqui30.getTime() + 60 * 60_000)));
  const [obs, setObs] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const taxas = useTaxas();

  useEffect(() => {
    supabase.rpc("perfil_cuidadora", { p_id: id }).then(({ data }) => {
      setC(data);
      if (data?.servicos?.[0]) setServico(data.servicos[0].id);
    });
    if (perfil) supabase.from("pets").select("id,nome").eq("tutor_id", perfil.id).then(({ data }) => {
      setPets(data ?? []);
      if (data?.length === 1) setSelPets([data[0].id]);
    });
  }, [id, perfil]);

  const s = c?.servicos?.find((x: any) => x.id === servico);

  // ajusta o fim pela duração do serviço
  useEffect(() => {
    if (!s || s.tipo === "hospedagem") return;
    const ini = new Date(inicio);
    if (!isNaN(+ini)) setFim(localISO(new Date(ini.getTime() + (s.duracao_min || 60) * 60_000)));
  }, [inicio, servico]); // eslint-disable-line react-hooks/exhaustive-deps

  const estimativa = useMemo(() => {
    if (!s || !selPets.length) return null;
    const dias = s.tipo === "hospedagem" ? Math.max(1, Math.ceil((+new Date(fim) - +new Date(inicio)) / 86_400_000)) : 1;
    return calcularValores((s.preco_centavos + s.adicional_pet_centavos * (selPets.length - 1)) * dias, taxas);
  }, [s, selPets, inicio, fim, taxas]);

  async function chamar(e: FormEvent) {
    e.preventDefault();
    if (!selPets.length) return setMsg("Escolha qual cão vai ser atendido.");
    setEnviando(true); setMsg(null);
    const { data, error } = await supabase.rpc("criar_agendamento", {
      p_servico: servico, p_pet_ids: selPets,
      p_inicio: new Date(inicio).toISOString(), p_fim: new Date(fim).toISOString(), p_obs: obs || null,
    });
    setEnviando(false);
    if (error) return setMsg(erroMsg(error));
    nav(`/agendamentos/${data}`, { replace: true });
  }

  if (!c) return <Carregando />;

  return (
    <>
      <Cabecalho titulo={c.nome} voltar />
      <div className="card">
        <div className="item">
          <Avatar url={c.foto_url} nome={c.nome} tam={76} />
          <div className="info">
            <b>{c.nome} {c.verificada && <span className="badge azul">✔ Verificada</span>} {c.tem_cnpj && <span className="badge verde">Empresa (CNPJ)</span>}</b>
            <span>{c.categorias?.map((k: string) => <span key={k} className="chip">{CATEGORIAS[k]}</span>)}</span>
            <span className="pequeno"><span className="estrela">★</span> {Number(c.nota_media).toFixed(1)} ({c.total_avaliacoes} avaliações)</span>
            <span className="muted pequeno" style={{ display: "block" }}>{[c.bairro, c.cidade].filter(Boolean).join(", ")}{c.experiencia_anos ? ` · ${c.experiencia_anos} anos de experiência` : ""}</span>
          </div>
        </div>
        {c.bio && <p>{c.bio}</p>}
        {c.disponibilidade?.length > 0 && (
          <p className="muted pequeno">🗓️ Atende: {c.disponibilidade.map((d: any) => `${DIAS[d.dia]} ${d.inicio.slice(0, 5)}–${d.fim.slice(0, 5)}`).join(" · ")}</p>
        )}
      </div>

      <form className="card form" onSubmit={chamar}>
        <h2>Chamar {c.nome.split(" ")[0]}</h2>
        <label>Serviço</label>
        {c.servicos.map((x: any) => (
          <label key={x.id} className="check card" style={{ padding: 10, marginBottom: 6 }}>
            <input type="radio" name="serv" checked={servico === x.id} onChange={() => setServico(x.id)} />
            <span style={{ flex: 1 }}>{TIPOS_SERVICO[x.tipo]}{x.duracao_min ? ` · ${x.duracao_min} min` : ""}
              {x.descricao && <span className="muted pequeno" style={{ display: "block" }}>{x.descricao}</span>}</span>
            <span className="preco">{reais(x.preco_centavos)}{x.tipo === "hospedagem" ? "/dia" : ""}</span>
          </label>
        ))}

        <label>Quais cães?</label>
        <div style={{ marginBottom: 10 }}>
          {pets.length === 0 && <p className="aviso">Cadastre um cão na tela Início antes de agendar.</p>}
          {pets.map((p) => (
            <span key={p.id} className={`chip ${selPets.includes(p.id) ? "sel" : ""}`}
              onClick={() => setSelPets(selPets.includes(p.id) ? selPets.filter((x) => x !== p.id) : [...selPets, p.id])}>🐶 {p.nome}</span>
          ))}
        </div>

        <div className="grid2">
          <label>{s?.tipo === "hospedagem" ? "Entrada" : "Início"}<input className="input" type="datetime-local" value={inicio} onChange={(e) => setInicio(e.target.value)} required /></label>
          <label>{s?.tipo === "hospedagem" ? "Saída" : "Fim"}<input className="input" type="datetime-local" value={fim} onChange={(e) => setFim(e.target.value)} required /></label>
        </div>
        <label>Observações para a cuidadora<textarea className="input" value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Ex.: a chave fica com o porteiro" /></label>

        {estimativa
          ? <ResumoValores visao="tutor" {...estimativa} taxas={taxas} />
          : <p className="muted pequeno">Escolha o serviço e o cão para ver o valor.</p>}
        <p className="muted pequeno">Você só paga (Pix) depois que a cuidadora aceitar. O valor fica protegido até o fim do serviço.</p>
        {msg && <p className="aviso erro">{msg}</p>}
        <button className="btn" disabled={enviando || !servico}>{enviando ? "Enviando..." : "📣 Chamar cuidadora"}</button>
      </form>

      {c.avaliacoes?.length > 0 && <>
        <div className="secao">Avaliações</div>
        {c.avaliacoes.map((a: any, i: number) => (
          <div key={i} className="card">
            <b><span className="estrela">{"★".repeat(a.nota)}</span> {a.tutor}</b> <span className="muted pequeno">{fData(a.data)}</span>
            {a.comentario && <p>{a.comentario}</p>}
          </div>
        ))}
      </>}
    </>
  );
}
