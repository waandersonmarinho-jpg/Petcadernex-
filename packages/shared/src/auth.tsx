import { BaixarApp, LinkOutroApp } from "./components/BaixarApp";
import { createContext, useContext, useEffect, useState, type ReactNode, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase, erroMsg } from "./supabase";
import { Carrossel } from "./components/Carrossel";

export type Perfil = { id: string; tipo: "tutor" | "cuidadora" | "admin"; nome: string; foto_url: string | null;
  suspenso_ate?: string | null; suspenso_motivo?: string | null };

type Ctx = {
  session: Session | null;
  perfil: Perfil | null;
  carregando: boolean;
  recarregarPerfil: () => Promise<void>;
  sair: () => Promise<void>;
};

const AuthCtx = createContext<Ctx>(null as any);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [carregando, setCarregando] = useState(true);

  async function carregarPerfil(uid?: string) {
    if (!uid) { setPerfil(null); return; }
    const { data } = await supabase.from("profiles").select("*").eq("id", uid).single();
    setPerfil((data as Perfil) ?? null);
  }

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      await carregarPerfil(data.session?.user.id);
      setCarregando(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_ev, s) => {
      setSession(s);
      carregarPerfil(s?.user.id);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  return (
    <AuthCtx.Provider value={{
      session, perfil, carregando,
      recarregarPerfil: () => carregarPerfil(session?.user.id),
      sair: async () => { await supabase.auth.signOut(); setPerfil(null); },
    }}>
      {children}
    </AuthCtx.Provider>
  );
}

/** Tela de entrar / criar conta. `tipo` define o app (tutor ou cuidadora). */
export function AuthPage({ tipo, titulo, subtitulo, modoInicial = "entrar" }: { tipo: "tutor" | "cuidadora"; titulo: string; subtitulo: string; modoInicial?: "entrar" | "criar" }) {
  const [modo, setModo] = useState<"entrar" | "criar" | "esqueci">(modoInicial);
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setMsg(null); setOcupado(true);
    try {
      if (modo === "criar") {
        const { data, error } = await supabase.auth.signUp({
          email, password: senha,
          options: { data: { tipo, nome }, emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        // Sem confirmação de e-mail no Supabase, o cadastro já volta logado e o app abre sozinho.
        if (!data.session) setMsg("Conta criada! Confira seu e-mail para confirmar o cadastro.");
      } else if (modo === "entrar") {
        const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + "/perfil" });
        if (error) throw error;
        setMsg("Enviamos um link para redefinir a senha.");
      }
    } catch (err) {
      setMsg(erroMsg(err));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="auth">
      <div className="auth-topo">
        <img src="/icon-192.png" alt="" width={72} height={72} />
        <h1>{titulo}</h1>
        <p>{subtitulo}</p>
        <BaixarApp app={tipo === "tutor" ? "tutor" : "pro"} />
      </div>
      <div className="auth-fotos">
        <Carrossel altura={190} legendas={tipo === "tutor"
          ? ["Dog walkers perto de você", "Passeios em grupo com segurança", "Acompanhe o passeio ao vivo", "Profissionais verificados", "Pague com Pix com segurança"]
          : ["Ganhe como dog walker", "Passeie com vários cães", "Receba pedidos da sua região", "GPS profissional no passeio", "Receba por Pix"]} />
      </div>
      <form className="card auth-card" onSubmit={enviar}>
        <div className="abas">
          <button type="button" className={modo === "entrar" ? "ativa" : ""} onClick={() => setModo("entrar")}>Entrar</button>
          <button type="button" className={modo === "criar" ? "ativa" : ""} onClick={() => setModo("criar")}>Criar conta</button>
        </div>
        {modo === "criar" && (
          <label>Nome completo<input className="input" value={nome} onChange={(e) => setNome(e.target.value)} required /></label>
        )}
        <label>E-mail<input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" /></label>
        {modo !== "esqueci" && (
          <label>Senha<input className="input" type="password" value={senha} onChange={(e) => setSenha(e.target.value)} required minLength={6}
            autoComplete={modo === "criar" ? "new-password" : "current-password"} /></label>
        )}
        {msg && <p className="aviso">{msg}</p>}
        <button className="btn" disabled={ocupado}>
          {ocupado ? "Aguarde..." : modo === "entrar" ? "Entrar" : modo === "criar" ? "Criar conta" : "Enviar link"}
        </button>
        {modo === "entrar" && <button type="button" className="link" onClick={() => setModo("esqueci")}>Esqueci minha senha</button>}
        {/* Google só no app do tutor: contas novas pelo Google nascem como "tutor" */}
        {tipo === "tutor" && (
          <button type="button" className="btn sec" onClick={async () => {
            const { error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.origin } });
            if (error) setMsg(erroMsg(error));
          }}>Entrar com Google</button>
        )}
      </form>
      <LinkOutroApp app={tipo === "tutor" ? "tutor" : "pro"} />
    </div>
  );
}

/** Garante que só o tipo certo de conta use cada app */
export function Protegido({ tipo, login, children }: { tipo: "tutor" | "cuidadora"; login: ReactNode; children: ReactNode }) {
  const { session, perfil, carregando, sair } = useAuth();
  if (carregando || (session && !perfil)) return <div className="centro"><div className="spinner" /></div>;
  if (!session) return <>{login}</>;
  if (perfil?.suspenso_ate && new Date(perfil.suspenso_ate) > new Date()) {
    const semPrazo = new Date(perfil.suspenso_ate).getFullYear() > 9000 || perfil.suspenso_ate === "infinity";
    return (
      <div className="centro pad">
        <div className="card">
          <h2>🚫 Conta suspensa</h2>
          <p>{semPrazo ? "Sua conta está suspensa." : `Sua conta está suspensa até ${new Date(perfil.suspenso_ate).toLocaleString("pt-BR")}.`}</p>
          {perfil.suspenso_motivo && <p className="pequeno">Motivo: {perfil.suspenso_motivo}</p>}
          <p className="muted pequeno">Para recorrer, fale com o suporte: contato@petcadernex.com.br</p>
          <button className="btn sec" onClick={sair}>Sair</button>
        </div>
      </div>
    );
  }
  if (perfil && perfil.tipo !== tipo && perfil.tipo !== "admin") {
    const outro = tipo === "tutor" ? "pro.petcadernex.com.br" : "petcadernex.com.br";
    return (
      <div className="centro pad">
        <div className="card">
          <h2>Conta de {perfil.tipo === "tutor" ? "tutor" : "cuidadora"}</h2>
          <p>Esta conta é usada no outro app. Acesse <b>{outro}</b> ou entre com outra conta.</p>
          <a className="btn" href={`https://${outro}`}>Ir para {outro}</a>
          <button className="btn sec" onClick={sair}>Sair</button>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}
