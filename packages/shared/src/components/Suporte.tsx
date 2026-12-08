// Ajuda e suporte: o usuário abre um chamado e acompanha a resposta.
// Também mostra uma tela amigável quando algo quebra (e avisa o suporte sozinho).
import { Component, useEffect, useState, type ReactNode } from "react";
import { supabase, erroMsg } from "../supabase";
import { dataHora } from "../format";
import { infoDispositivo, registrarErro } from "../monitor";

const CATS: [string, string][] = [["duvida", "Dúvida"], ["erro", "Erro no app"], ["pagamento", "Pagamento / Pix"],
  ["denuncia", "Denúncia"], ["sugestao", "Sugestão"], ["outro", "Outro"]];

export function SuporteUsuario({ app }: { app: "tutor" | "pro" }) {
  const [cat, setCat] = useState("duvida");
  const [assunto, setAssunto] = useState("");
  const [texto, setTexto] = useState("");
  const [lista, setLista] = useState<any[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function carregar() {
    const { data } = await supabase.from("suporte_chamados").select("*").order("criado_em", { ascending: false }).limit(20);
    setLista(data ?? []);
  }
  useEffect(() => { carregar(); }, []);

  async function enviar() {
    setEnviando(true); setMsg(null);
    const { error } = await supabase.rpc("abrir_chamado", {
      p_app: app, p_categoria: cat, p_assunto: assunto, p_mensagem: texto, p_dispositivo: infoDispositivo(), p_agendamento: null,
    });
    setEnviando(false);
    if (error) return setMsg(erroMsg(error));
    setAssunto(""); setTexto(""); setMsg("Recebemos sua mensagem ✔ A resposta aparece aqui embaixo.");
    carregar();
  }

  return (
    <>
      <label>Tipo<select className="input" value={cat} onChange={(e) => setCat(e.target.value)}>
        {CATS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
      <label>Assunto<input className="input" maxLength={120} value={assunto} onChange={(e) => setAssunto(e.target.value)} placeholder="Ex.: o mapa não abre" /></label>
      <label>Conte o que aconteceu<textarea className="input" rows={4} maxLength={4000} value={texto} onChange={(e) => setTexto(e.target.value)} /></label>
      <p className="muted pequeno">Enviamos junto o modelo do celular e do navegador para achar o erro mais rápido. Nunca peça nem envie sua senha.</p>
      {msg && <p className="aviso">{msg}</p>}
      <button className="btn" disabled={enviando || assunto.trim().length < 3 || texto.trim().length < 5} onClick={enviar}>
        {enviando ? "Enviando..." : "Enviar para o suporte"}</button>
      {lista.length > 0 && <div className="secao">Meus chamados</div>}
      {lista.map((c) => (
        <div key={c.id} className="card pequeno">
          <b>{c.assunto}</b> <span className={`badge ${c.status === "aberto" ? "amarelo" : "verde"}`}>{c.status === "aberto" ? "Aguardando" : c.status === "respondido" ? "Respondido" : "Resolvido"}</span>
          <p className="muted">{dataHora(c.criado_em)} · {CATS.find(([k]) => k === c.categoria)?.[1]}</p>
          <p>{c.mensagem}</p>
          {c.resposta && <p className="aviso">💬 <b>Suporte:</b> {c.resposta}</p>}
        </div>
      ))}
    </>
  );
}

/** Se uma tela quebrar, mostra uma mensagem amigável em vez da tela branca */
export class ProtecaoErros extends Component<{ children: ReactNode }, { erro: Error | null }> {
  state = { erro: null as Error | null };
  static getDerivedStateFromError(erro: Error) { return { erro }; }
  componentDidCatch(erro: Error, info: { componentStack?: string | null }) {
    registrarErro(erro.message, `${erro.stack ?? ""}\n${info.componentStack ?? ""}`);
  }
  render() {
    if (!this.state.erro) return this.props.children;
    return (
      <div className="centro pad">
        <div className="card">
          <h2>😕 Algo deu errado</h2>
          <p>Já avisamos a nossa equipe automaticamente. Tente abrir de novo.</p>
          <button className="btn" onClick={() => { this.setState({ erro: null }); location.href = "/"; }}>Voltar ao início</button>
          <button className="btn sec" onClick={() => location.reload()}>Recarregar</button>
        </div>
      </div>
    );
  }
}
