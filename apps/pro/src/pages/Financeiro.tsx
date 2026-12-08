import { useEffect, useMemo, useState } from "react";
import { supabase, useAuth, reais, dataHora, TIPOS_SERVICO, Carregando, baixarComprovante, mascararChave } from "@petcadernex/shared";

const REPASSE: Record<string, { texto: string; cor: string }> = {
  retido: { texto: "Retido até o fim do serviço", cor: "amarelo" },
  liberado: { texto: "Liberado · a receber", cor: "azul" },
  processando: { texto: "Enviando Pix...", cor: "azul" },
  creditado: { texto: "Na sua subconta · aguardando saque", cor: "azul" },
  transferido: { texto: "Pix enviado", cor: "verde" },
  erro: { texto: "Em análise pelo suporte", cor: "vermelho" },
  cancelado: { texto: "Cancelado", cor: "cinza" },
};

export default function Financeiro() {
  const { perfil } = useAuth();
  const [linhas, setLinhas] = useState<any[] | null>(null);
  const [mes, setMes] = useState(new Date().toISOString().slice(0, 7));
  const [recarga, setRecarga] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [chave, setChave] = useState<string | null>(null);

  useEffect(() => {
    if (!perfil) return;
    supabase.from("cuidadoras").select("tipo_chave_pix, chave_pix").eq("profile_id", perfil.id).maybeSingle()
      .then(({ data }) => setChave(mascararChave(data?.tipo_chave_pix, data?.chave_pix)));
  }, [perfil]);

  function comprovante(l: any) {
    const a = l.agendamento;
    baixarComprovante({
      visao: "pro", pagamentoId: l.id, correlationId: l.correlation_id, servico: TIPOS_SERVICO[a.tipo_servico],
      inicio: a.inicio, tutorNome: a.tutor?.nome, profissionalNome: perfil?.nome,
      precoServico: a.preco_servico_centavos, taxaProfissional: a.taxa_profissional_centavos,
      total: l.valor_centavos, repasse: l.repasse_centavos, pagoEm: l.pago_em,
      repasseStatus: l.repasse_status, repasseEm: l.repasse_em, chavePix: chave,
      percentProfissional: a.preco_servico_centavos ? Math.round((a.taxa_profissional_centavos / a.preco_servico_centavos) * 100) : undefined,
    });
  }

  async function receberAgora() {
    setEnviando(true); setMsg(null);
    const { data, error } = await supabase.functions.invoke("woovi-repasse");
    setEnviando(false);
    let m = data?.error ?? error?.message;
    try { m = (await (error as any)?.context?.json())?.error ?? m; } catch { /* ignore */ }
    setMsg(data?.transferido ? `✅ Pix de ${reais(data.transferido)} enviado para sua chave.` : m ?? "Nada a receber agora.");
    setRecarga((x) => x + 1);
  }

  useEffect(() => {
    if (!perfil) return;
    supabase.from("pagamentos")
      .select("*, agendamento:agendamentos!inner(id, tipo_servico, inicio, cuidadora_id, preco_servico_centavos, taxa_profissional_centavos, tutor:profiles!agendamentos_tutor_id_fkey(nome))")
      .eq("agendamento.cuidadora_id", perfil.id).eq("status", "pago")
      .order("pago_em", { ascending: false }).limit(500)
      .then(({ data }) => setLinhas(data ?? []));
  }, [perfil, recarga]);

  const doMes = useMemo(() => (linhas ?? []).filter((l) => (l.pago_em ?? "").slice(0, 7) === mes), [linhas, mes]);
  const soma = (f: (l: any) => boolean) => doMes.filter(f).reduce((s, l) => s + l.repasse_centavos, 0);

  if (!linhas) return <Carregando />;
  return (
    <>
      <h1>Meus ganhos</h1>
      <label>Mês<input className="input" type="month" value={mes} onChange={(e) => setMes(e.target.value)} /></label>
      <div className="card">
        <span className="muted">Total do mês (líquido)</span>
        <div className="total">{reais(soma((l) => l.repasse_status !== "cancelado"))}</div>
        <div className="stats" style={{ gridTemplateColumns: "repeat(3,1fr)", marginTop: 10 }}>
          <div><b>{reais(soma((l) => l.repasse_status === "retido"))}</b><span>Retido</span></div>
          <div><b>{reais(soma((l) => ["liberado", "processando", "creditado", "erro"].includes(l.repasse_status)))}</b><span>A receber</span></div>
          <div><b>{reais(soma((l) => l.repasse_status === "transferido"))}</b><span>Recebido</span></div>
        </div>
        <p className="muted pequeno">{doMes.length} atendimentos pagos. Ao finalizar cada serviço, o Pix vai direto para a sua chave (CPF) cadastrada no Perfil.</p>
        {(linhas ?? []).some((l) => ["liberado", "creditado"].includes(l.repasse_status)) && (
          <button className="btn verde" disabled={enviando} onClick={receberAgora}>{enviando ? "Enviando..." : "Receber agora no Pix"}</button>
        )}
        {msg && <p className="aviso">{msg}</p>}
      </div>
      {doMes.map((l) => (
        <div key={l.id} className="card item">
          <div className="info">
            <b>{TIPOS_SERVICO[l.agendamento.tipo_servico]} · {l.agendamento.tutor?.nome}</b>
            <span className="muted pequeno">{dataHora(l.agendamento.inicio)} · serviço {reais(l.agendamento.preco_servico_centavos)} · taxa 5% {reais(l.agendamento.taxa_profissional_centavos)}</span>
            <span className={`badge ${REPASSE[l.repasse_status].cor}`}>{REPASSE[l.repasse_status].texto}</span>
          </div>
          <div style={{ textAlign: "right" }}>
            <span className="preco">{reais(l.repasse_centavos)}</span>
            <button className="btn sec pequeno" style={{ marginTop: 6 }} onClick={() => comprovante(l)}>📄 PDF</button>
          </div>
        </div>
      ))}
    </>
  );
}
