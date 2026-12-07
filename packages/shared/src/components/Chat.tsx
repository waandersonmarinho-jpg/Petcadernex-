import { useEffect, useRef, useState, type FormEvent } from "react";
import { supabase, enviarImagem } from "../supabase";
import { useAuth } from "../auth";
import { hora } from "../format";
import { FotoPrivada } from "./Diario";

type Msg = { id: string; remetente_id: string; texto: string | null; midia_caminho: string | null; created_at: string };

export function Chat({ agendamentoId, bloqueado = false }: { agendamentoId: string; bloqueado?: boolean }) {
  const { perfil } = useAuth();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const fim = useRef<HTMLDivElement>(null);

  useEffect(() => {
    supabase.from("mensagens").select("*").eq("agendamento_id", agendamentoId).order("created_at").limit(500)
      .then(({ data }) => setMsgs((data as Msg[]) ?? []));
    const canal = supabase.channel(`chat-${agendamentoId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "mensagens", filter: `agendamento_id=eq.${agendamentoId}` },
        (m) => setMsgs((atual) => atual.some((x) => x.id === (m.new as Msg).id) ? atual : [...atual, m.new as Msg]))
      .subscribe();
    return () => { supabase.removeChannel(canal); };
  }, [agendamentoId]);

  useEffect(() => { fim.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, [msgs.length]);

  // marca como lidas as mensagens da outra pessoa
  useEffect(() => {
    if (!perfil || !msgs.length) return;
    supabase.from("mensagens").update({ lida: true })
      .eq("agendamento_id", agendamentoId).neq("remetente_id", perfil.id).eq("lida", false).then(() => {});
  }, [msgs.length, agendamentoId, perfil]);

  async function enviar(e?: FormEvent, arquivo?: File) {
    e?.preventDefault();
    if (!perfil || (!texto.trim() && !arquivo)) return;
    setEnviando(true);
    try {
      const midia = arquivo ? await enviarImagem("visitas", agendamentoId, arquivo) : null;
      const { error } = await supabase.from("mensagens").insert({
        agendamento_id: agendamentoId, remetente_id: perfil.id, texto: texto.trim() || null, midia_caminho: midia,
      });
      if (error) throw error;
      setTexto("");
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="chat">
      <div className="chat-msgs">
        {!msgs.length && <p className="muted centro-txt">Nenhuma mensagem ainda. Diga olá! 👋</p>}
        {msgs.map((m) => (
          <div key={m.id} className={`bolha ${m.remetente_id === perfil?.id ? "minha" : ""}`}>
            {m.midia_caminho && <FotoPrivada caminho={m.midia_caminho} />}
            {m.texto && <p>{m.texto}</p>}
            <span>{hora(m.created_at)}</span>
          </div>
        ))}
        <div ref={fim} />
      </div>
      {!bloqueado && (
        <form className="chat-form" onSubmit={enviar}>
          <label className="btn-icone" title="Enviar foto">
            📷<input type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && enviar(undefined, e.target.files[0])} />
          </label>
          <input className="input" placeholder="Mensagem" value={texto} onChange={(e) => setTexto(e.target.value)} />
          <button className="btn" disabled={enviando}>Enviar</button>
        </form>
      )}
    </div>
  );
}
