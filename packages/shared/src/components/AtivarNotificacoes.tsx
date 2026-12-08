// Cartão para ativar as notificações no celular
import { useEffect, useState } from "react";
import { ativarPush, estadoPush, sincronizarPush, type EstadoPush } from "../push";

export function AtivarNotificacoes({ app, texto }: { app: "tutor" | "pro"; texto: string }) {
  const [estado, setEstado] = useState<EstadoPush | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => { estadoPush().then(setEstado); sincronizarPush(app); }, [app]);

  if (!estado || estado === "ativo") {
    return estado === "ativo" ? <p className="muted pequeno">🔔 Notificações ativas neste aparelho.</p> : null;
  }

  async function ativar() {
    setOcupado(true); setMsg(null);
    try { await ativarPush(app); setEstado("ativo"); }
    catch (e) { setMsg((e as Error).message); setEstado(await estadoPush()); }
    finally { setOcupado(false); }
  }

  return (
    <div className="card notif">
      <b>🔔 Ative as notificações</b>
      <p className="muted pequeno">{texto}</p>
      {estado === "instalar" && <p className="aviso pequeno">No iPhone: toque em <b>Compartilhar</b> → <b>Adicionar à Tela de Início</b>, abra o app pelo ícone e volte aqui.</p>}
      {estado === "bloqueado" && <p className="aviso erro pequeno">As notificações estão bloqueadas. No Chrome: toque no cadeado ao lado do endereço → <b>Permissões</b> → <b>Notificações</b> → Permitir.</p>}
      {estado === "sem-suporte" && <p className="aviso erro pequeno">Este navegador não aceita notificações. Abra no <b>Chrome</b>.</p>}
      {estado === "inativo" && <button className="btn" disabled={ocupado} onClick={ativar}>{ocupado ? "Ativando..." : "Ativar notificações"}</button>}
      {msg && <p className="aviso erro pequeno">{msg}</p>}
    </div>
  );
}
