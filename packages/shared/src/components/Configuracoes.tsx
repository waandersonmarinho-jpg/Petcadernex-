import { Icone } from "./Layout";
// Peças da tela de Configurações (usadas nos dois apps)
import { useEffect, useState, type ReactNode } from "react";
import { supabase, erroMsg } from "../supabase";
import { useAuth } from "../auth";
import { estadoPush, ativarPush, desativarPush, type EstadoPush } from "../push";
import { somAtivo, definirSom, latir } from "../alerta";

/** Seção que abre e fecha */
export function Secao({ icone, titulo, sub, aberta, perigo, children }: {
  icone: string; titulo: string; sub?: string; aberta?: boolean; perigo?: boolean; children: ReactNode;
}) {
  return (
    <details className={`config ${perigo ? "perigo" : ""}`} open={aberta}>
      <summary><span className="config-ic"><Icone icone={icone} tam={34} /></span><span>{titulo}{sub && <span className="sub">{sub}</span>}</span></summary>
      <div className="config-corpo">{children}</div>
    </details>
  );
}

/** Notificações (push) e, no app Pro, o latido */
export function NotificacoesConfig({ app, comLatido }: { app: "tutor" | "pro"; comLatido?: boolean }) {
  const [estado, setEstado] = useState<EstadoPush | null>(null);
  const [som, setSom] = useState(somAtivo());
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { estadoPush().then(setEstado); }, []);

  async function alternar(ligar: boolean) {
    setMsg(null);
    try { ligar ? await ativarPush(app) : await desativarPush(); }
    catch (e) { setMsg((e as Error).message); }
    setEstado(await estadoPush());
  }

  return (
    <>
      <div className="online-toggle">
        <div><b>Notificações no celular</b>
          <p className="muted pequeno">{estado === "ativo" ? "Ativas neste aparelho." : estado === "bloqueado" ? "Bloqueadas no navegador: libere em Configurações do site → Notificações." : estado === "instalar" ? "No iPhone, instale o app na tela inicial primeiro." : estado === "sem-suporte" ? "Este navegador não aceita notificações." : "Desligadas."}</p></div>
        <label className="switch"><input type="checkbox" checked={estado === "ativo"} disabled={estado === "bloqueado" || estado === "sem-suporte" || estado === "instalar"}
          onChange={(e) => alternar(e.target.checked)} /><span /></label>
      </div>
      {comLatido && (
        <div className="online-toggle" style={{ marginTop: 12 }}>
          <div><b>Latido de alerta</b><p className="muted pequeno">"Au-au" quando chega pedido com o app aberto.</p>
            <button className="btn sec pequeno" onClick={() => latir()}>🐕 Testar</button></div>
          <label className="switch"><input type="checkbox" checked={som} onChange={(e) => { setSom(e.target.checked); definirSom(e.target.checked); }} /><span /></label>
        </div>
      )}
      {msg && <p className="aviso erro">{msg}</p>}
    </>
  );
}

/** E-mail, senha e sair */
export function ContaSeguranca() {
  const { session, sair } = useAuth();
  const [email, setEmail] = useState(session?.user.email ?? "");
  const [senha, setSenha] = useState("");
  const [senha2, setSenha2] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  async function trocarEmail() {
    setMsg(null);
    const { error } = await supabase.auth.updateUser({ email: email.trim() });
    setMsg(error ? erroMsg(error) : "E-mail atualizado ✔ (se pedir confirmação, confira a caixa de entrada).");
  }
  async function trocarSenha() {
    setMsg(null);
    if (senha.length < 6) return setMsg("A senha precisa ter pelo menos 6 caracteres.");
    if (senha !== senha2) return setMsg("As senhas não são iguais.");
    const { error } = await supabase.auth.updateUser({ password: senha });
    if (error) return setMsg(erroMsg(error));
    setSenha(""); setSenha2(""); setMsg("Senha alterada ✔");
  }
  async function sairDeTodos() {
    await supabase.auth.signOut({ scope: "global" });
  }

  return (
    <>
      <label>E-mail<input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <button className="btn sec" disabled={!email || email === session?.user.email} onClick={trocarEmail}>Salvar e-mail</button>
      <div className="grid2" style={{ marginTop: 14 }}>
        <label>Nova senha<input className="input" type="password" autoComplete="new-password" value={senha} onChange={(e) => setSenha(e.target.value)} /></label>
        <label>Repita a senha<input className="input" type="password" autoComplete="new-password" value={senha2} onChange={(e) => setSenha2(e.target.value)} /></label>
      </div>
      <button className="btn sec" disabled={!senha} onClick={trocarSenha}>Trocar senha</button>
      {msg && <p className="aviso">{msg}</p>}
      <button className="btn sec" onClick={sair}>Sair deste aparelho</button>
      <button className="link" onClick={sairDeTodos}>Sair de todos os aparelhos</button>
    </>
  );
}

/** Excluir a conta (LGPD) */
export function ExcluirConta() {
  const { perfil, sair } = useAuth();
  const [pend, setPend] = useState<string[] | null>(null);
  const [conf, setConf] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    if (perfil) supabase.rpc("pendencias_exclusao", { p_id: perfil.id }).then(({ data }) => setPend(data ?? []));
  }, [perfil]);

  async function excluir() {
    setOcupado(true); setMsg(null);
    const { data, error } = await supabase.functions.invoke("excluir-conta", { body: { confirmacao: conf } });
    let m = data?.error ?? error?.message;
    try { m = (await (error as any)?.context?.json())?.error ?? m; } catch { /* ignore */ }
    setOcupado(false);
    if (!data?.ok) return setMsg(m ?? "Não foi possível excluir agora.");
    await sair();
    window.location.href = "/";
  }

  return (
    <>
      <p className="pequeno">Ao excluir, apagamos seu nome, foto, documentos, endereço, telefone, CPF, chave Pix, pets e serviços. Ficam só os registros dos pagamentos já feitos, sem seu nome, como a lei exige. <b>Não dá para desfazer.</b></p>
      {pend && pend.length > 0 && <div className="aviso erro">{pend.map((p) => <p key={p} className="pequeno">• {p}</p>)}</div>}
      <label>Para confirmar, digite <b>EXCLUIR</b><input className="input" value={conf} onChange={(e) => setConf(e.target.value.toUpperCase())} /></label>
      {msg && <p className="aviso erro">{msg}</p>}
      <button className="btn perigo" disabled={conf !== "EXCLUIR" || ocupado || !!pend?.length} onClick={excluir}>
        {ocupado ? "Excluindo..." : "Excluir minha conta definitivamente"}
      </button>
    </>
  );
}
