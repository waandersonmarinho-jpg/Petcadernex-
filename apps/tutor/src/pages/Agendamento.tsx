// Detalhe do agendamento (tutor): Pix Woovi, código de retirada, acompanhamento ao vivo, diário e chat.
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import {
  supabase, Cabecalho, Avatar, StatusBadge, Carregando, Chat, Diario,
  reais, dataHora, TIPOS_SERVICO, erroMsg, ResumoValores, latir, prepararSom, AvaliarCard,
  useAuth, baixarComprovante,
} from "@petcadernex/shared";

export default function Agendamento() {
  const { id } = useParams() as { id: string };
  const [ag, setAg] = useState<any>(null);
  const [pag, setPag] = useState<any>(null);
  const { perfil } = useAuth();
  const [codigo, setCodigo] = useState<string | null>(null);
  const [contato, setContato] = useState<any>(null);
  const [aba, setAba] = useState<"diario" | "chat">("diario");
  const [gerando, setGerando] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [avaliado, setAvaliado] = useState(false);

  async function carregar() {
    const { data } = await supabase.from("agendamentos")
      .select("*, cuidadora:profiles!agendamentos_cuidadora_id_fkey(id, nome, foto_url)").eq("id", id).single();
    setAg(data);
    const { data: p } = await supabase.from("pagamentos").select("*").eq("agendamento_id", id)
      .order("created_at", { ascending: false }).limit(1).maybeSingle();
    setPag(p);
    if (data && ["pago", "em_andamento", "concluido"].includes(data.status)) {
      const { data: c } = await supabase.from("codigos_retirada").select("codigo, usado_em").eq("agendamento_id", id).maybeSingle();
      setCodigo(c?.usado_em ? "usado" : c?.codigo ?? null);
      const { data: ct } = await supabase.rpc("contato_agendamento", { p_id: id });
      setContato(ct);
    }
    if (data?.status === "concluido") {
      const { data: av } = await supabase.from("avaliacoes").select("nota").eq("agendamento_id", id).maybeSingle();
      setAvaliado(!!av);
    }
  }

  useEffect(() => {
    prepararSom();
    carregar();
    // status e pagamento em tempo real (o Pix confirma sozinho)
    const canal = supabase.channel(`ag-${id}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "agendamentos", filter: `id=eq.${id}` }, (msg) => {
        // late quando a cuidadora aceita, quando o Pix confirma e quando o passeio começa
        if (["aceito", "pago", "em_andamento", "concluido"].includes((msg.new as any)?.status)) latir();
        carregar();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "pagamentos", filter: `agendamento_id=eq.${id}` }, carregar)
      .subscribe();
    return () => { supabase.removeChannel(canal); };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function gerarPix() {
    setGerando(true); setMsg(null);
    const { data, error } = await supabase.functions.invoke("woovi-cobranca", { body: { agendamento_id: id } });
    setGerando(false);
    if (error || data?.error) {
      let m = data?.error ?? error?.message;
      try { m = (await (error as any)?.context?.json())?.error ?? m; } catch { /* ignore */ }
      return setMsg(m ?? "Erro ao gerar o Pix");
    }
    setPag(data.pagamento);
  }

  async function copiar() {
    await navigator.clipboard.writeText(pag.br_code);
    setCopiado(true); setTimeout(() => setCopiado(false), 2500);
  }

  async function cancelar() {
    if (!confirm("Cancelar este agendamento?")) return;
    const { error } = await supabase.rpc("cancelar_agendamento", { p_id: id });
    if (error) setMsg(erroMsg(error)); else carregar();
  }

  async function avaliar(nota: number, comentario: string) {
    const { error } = await supabase.rpc("avaliar", { p_agendamento: id, p_nota: nota, p_comentario: comentario || null });
    if (error) throw error;
    setAvaliado(true);
  }

  if (!ag) return <Carregando />;
  const pixValido = pag?.status === "aguardando" && new Date(pag.expira_em) > new Date();

  return (
    <>
      <Cabecalho titulo={TIPOS_SERVICO[ag.tipo_servico]} voltar />

      <div className="card">
        <div className="item">
          <Avatar url={ag.cuidadora?.foto_url} nome={ag.cuidadora?.nome} />
          <div className="info"><b>{ag.cuidadora?.nome}</b><span className="muted pequeno">{dataHora(ag.inicio)} → {dataHora(ag.fim)}</span></div>
          <StatusBadge status={ag.status} />
        </div>
        <ResumoValores visao="tutor" preco={ag.preco_servico_centavos} taxaCliente={ag.taxa_cliente_centavos}
          taxaApp={ag.taxa_app_centavos} taxaPro={ag.taxa_profissional_centavos} total={ag.valor_centavos} repasse={ag.repasse_centavos} />
        {pag?.status === "pago" && (
          <button className="btn sec" onClick={() => baixarComprovante({
            visao: "tutor", pagamentoId: pag.id, correlationId: pag.correlation_id, servico: TIPOS_SERVICO[ag.tipo_servico],
            inicio: ag.inicio, tutorNome: perfil?.nome, profissionalNome: ag.cuidadora?.nome,
            precoServico: ag.preco_servico_centavos, taxaCliente: ag.taxa_cliente_centavos, taxaApp: ag.taxa_app_centavos,
            taxaProfissional: ag.taxa_profissional_centavos, total: pag.valor_centavos, repasse: pag.repasse_centavos,
            pagoEm: pag.pago_em, repasseStatus: pag.repasse_status, repasseEm: pag.repasse_em,
            percentCliente: ag.preco_servico_centavos ? Math.round((ag.taxa_cliente_centavos / ag.preco_servico_centavos) * 100) : undefined,
          })}>📄 Comprovante de pagamento (PDF)</button>
        )}
        {contato?.telefone && <a className="btn sec" href={`https://wa.me/55${contato.telefone.replace(/\D/g, "").replace(/^55/, "")}`} target="_blank" rel="noreferrer">💬 WhatsApp da cuidadora</a>}
      </div>

      {msg && <p className="aviso erro">{msg}</p>}

      {ag.status === "pendente" && <div className="aviso">⏳ Pedido enviado. Você recebe aqui quando {ag.cuidadora?.nome?.split(" ")[0]} aceitar.</div>}

      {/* PAGAMENTO PIX (Woovi) */}
      {ag.status === "aceito" && (
        <div className="card pix">
          <h2>Pagar com Pix</h2>
          {!pixValido ? (
            <>
              <p className="muted">A cuidadora aceitou! Gere o Pix para confirmar o agendamento.</p>
              <button className="btn" onClick={gerarPix} disabled={gerando}>{gerando ? "Gerando..." : `Gerar Pix de ${reais(ag.valor_centavos)}`}</button>
            </>
          ) : (
            <>
              {pag.qr_code_image && <img src={pag.qr_code_image} alt="QR Code Pix" />}
              <p className="muted pequeno">Abra o app do seu banco e leia o QR Code ou use o Pix copia e cola.</p>
              <div className="copia">{pag.br_code}</div>
              <button className="btn" onClick={copiar}>{copiado ? "✔ Copiado!" : "📋 Copiar código Pix"}</button>
              {pag.payment_link && <a className="btn sec" href={pag.payment_link} target="_blank" rel="noreferrer">Abrir página de pagamento</a>}
              <p className="muted pequeno"><span className="spinner" style={{ width: 14, height: 14, borderWidth: 2, display: "inline-block", verticalAlign: "middle" }} /> Aguardando pagamento... confirma automaticamente. Vale até {dataHora(pag.expira_em)}.</p>
            </>
          )}
        </div>
      )}

      {/* CÓDIGO DE RETIRADA */}
      {ag.status === "pago" && codigo && codigo !== "usado" && (
        <div className="card">
          <h2>🔐 Código de retirada</h2>
          <p className="muted">Mostre este código para a cuidadora <b>somente na hora de entregar o cão</b>. Ela precisa dele para iniciar o atendimento.</p>
          <div className="codigo">{codigo}</div>
          <p className="muted pequeno">Nunca envie o código por mensagem antes da cuidadora chegar.</p>
        </div>
      )}

      {ag.status === "em_andamento" && <div className="aviso">✅ Cão entregue com o código. Acompanhe ao vivo abaixo.</div>}

      {/* AVALIAÇÃO */}
      {ag.status === "concluido" && !avaliado && (
        <AvaliarCard titulo={`Como foi com ${ag.cuidadora?.nome?.split(" ")[0] ?? "o profissional"}?`}
          subtitulo="Sua avaliação ajuda outros tutores a escolher."
          sugestoes={["Pontual", "Carinhoso com o cão", "Mandou fotos", "Boa comunicação", "Cuidadoso", "Seguiu as instruções"]}
          aoEnviar={avaliar} />
      )}
      {avaliado && <p className="aviso">⭐ Obrigado pela avaliação!</p>}

      {["pago", "em_andamento", "concluido", "aceito", "pendente"].includes(ag.status) && (
        <>
          <div className="abas">
            <button className={aba === "diario" ? "ativa" : ""} onClick={() => setAba("diario")}>🗺️ Ao vivo e diário</button>
            <button className={aba === "chat" ? "ativa" : ""} onClick={() => setAba("chat")}>💬 Chat</button>
          </div>
          {aba === "diario" ? <Diario agendamentoId={id} /> : <Chat agendamentoId={id} bloqueado={ag.status === "concluido"} />}
        </>
      )}

      {["pendente", "aceito", "pago"].includes(ag.status) && <button className="btn perigo" onClick={cancelar}>Cancelar agendamento</button>}
    </>
  );
}
