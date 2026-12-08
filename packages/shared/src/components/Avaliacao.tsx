// Avaliações nos dois sentidos: estrelas, sugestões rápidas e lista das avaliações recebidas
import { useEffect, useState } from "react";
import { supabase, erroMsg } from "../supabase";
import { data as fData, TIPOS_SERVICO } from "../format";

export function AvaliarCard({ titulo, subtitulo, sugestoes, aoEnviar }: {
  titulo: string; subtitulo?: string; sugestoes: string[];
  aoEnviar: (nota: number, comentario: string) => Promise<void>;
}) {
  const [nota, setNota] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [texto, setTexto] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const rotulos = ["", "Muito ruim", "Ruim", "Ok", "Bom", "Excelente"];

  async function enviar() {
    setEnviando(true); setMsg(null);
    try { await aoEnviar(nota, [tags.join(" · "), texto.trim()].filter(Boolean).join(". ")); }
    catch (e) { setMsg(erroMsg(e)); }
    finally { setEnviando(false); }
  }

  return (
    <div className="card avaliar">
      <h2>{titulo}</h2>
      {subtitulo && <p className="muted pequeno">{subtitulo}</p>}
      <div className="estrelas">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} className={n <= nota ? "on" : ""} onClick={() => setNota(n)} aria-label={`${n} estrelas`}>★</button>
        ))}
      </div>
      {nota > 0 && <p className="rotulo-nota">{rotulos[nota]}</p>}
      {nota > 0 && (
        <div style={{ margin: "6px 0 10px" }}>
          {sugestoes.map((s) => (
            <span key={s} className={`chip ${tags.includes(s) ? "sel" : ""}`}
              onClick={() => setTags(tags.includes(s) ? tags.filter((x) => x !== s) : [...tags, s])}>{s}</span>
          ))}
        </div>
      )}
      <textarea className="input" placeholder="Quer contar mais? (opcional)" value={texto} onChange={(e) => setTexto(e.target.value)} />
      {msg && <p className="aviso erro">{msg}</p>}
      <button className="btn" disabled={!nota || enviando} onClick={enviar}>{enviando ? "Enviando..." : "Enviar avaliação"}</button>
    </div>
  );
}

/** Nota do cliente (tutor) mostrada ao profissional */
export function NotaCliente({ rep }: { rep?: { nota_media: number; total: number; servicos: number } | null }) {
  if (!rep || !rep.total) return <span className="badge azul">🆕 Novo cliente</span>;
  return (
    <span className="badge amarelo" title={`${rep.servicos} serviços concluídos`}>
      ★ {Number(rep.nota_media).toFixed(1).replace(".", ",")} ({rep.total})
    </span>
  );
}

/** Busca a reputação de vários clientes de uma vez */
export async function buscarReputacao(ids: string[]) {
  const unicos = [...new Set(ids)].filter(Boolean);
  if (!unicos.length) return {} as Record<string, any>;
  const { data } = await supabase.rpc("reputacao_tutores", { p_ids: unicos });
  return Object.fromEntries((data ?? []).map((r: any) => [r.tutor_id, r])) as Record<string, any>;
}

/** Avaliações que eu recebi (como profissional ou como cliente) */
export function MinhasAvaliacoes({ titulo }: { titulo: string }) {
  const [lista, setLista] = useState<any[] | null>(null);
  useEffect(() => { supabase.rpc("minhas_avaliacoes").then(({ data }) => setLista(data ?? [])); }, []);
  if (!lista) return null;
  const media = lista.length ? lista.reduce((s, a) => s + a.nota, 0) / lista.length : 0;
  return (
    <>
      <div className="secao">{titulo}</div>
      <div className="card">
        {lista.length === 0 ? <p className="muted">Você ainda não recebeu avaliações.</p> : (
          <>
            <div className="linha">
              <span className="total">★ {media.toFixed(1).replace(".", ",")}</span>
              <span className="muted">{lista.length} {lista.length === 1 ? "avaliação" : "avaliações"}</span>
            </div>
            {lista.slice(0, 10).map((a, i) => (
              <div key={i} className="aval-item">
                <b><span className="estrela">{"★".repeat(a.nota)}</span><span className="muted">{"★".repeat(5 - a.nota)}</span> {a.autor?.split(" ")[0]}</b>
                <span className="muted pequeno"> · {TIPOS_SERVICO[a.tipo_servico] ?? ""} · {fData(a.data)}</span>
                {a.comentario && <p>{a.comentario}</p>}
              </div>
            ))}
          </>
        )}
      </div>
    </>
  );
}
