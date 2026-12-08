// Verificação de identidade do profissional: selfie na hora + foto do documento
import { useEffect, useState } from "react";
import { supabase, enviarImagem, erroMsg } from "../supabase";
import { useAuth } from "../auth";
import { data as fData } from "../format";

export function VerificacaoIdentidade() {
  const { perfil } = useAuth();
  const [v, setV] = useState<any>(undefined);
  const [selfie, setSelfie] = useState<File | null>(null);
  const [doc, setDoc] = useState<File | null>(null);
  const [tipo, setTipo] = useState("rg");
  const [msg, setMsg] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function carregar() {
    const { data } = await supabase.from("verificacoes").select("*").maybeSingle();
    setV(data ?? null);
  }
  useEffect(() => { carregar(); }, []);

  async function enviar() {
    if (!perfil || !selfie || !doc) return;
    setEnviando(true); setMsg(null);
    try {
      const s = await enviarImagem("documentos", perfil.id, selfie);
      const d = await enviarImagem("documentos", perfil.id, doc);
      const { error } = await supabase.rpc("enviar_verificacao", { p_selfie: s, p_documento: d, p_tipo: tipo });
      if (error) throw error;
      setSelfie(null); setDoc(null); setMsg("Enviado ✔ Nossa equipe analisa em até 2 dias úteis.");
      carregar();
    } catch (e) { setMsg(erroMsg(e)); } finally { setEnviando(false); }
  }

  if (v === undefined) return null;
  if (v?.status === "aprovado") return <p className="aviso">✅ Identidade verificada em {fData(v.analisado_em ?? v.enviado_em)}.</p>;

  const prev = (f: File | null) => (f ? URL.createObjectURL(f) : null);
  return (
    <>
      {v?.status === "pendente" && <p className="aviso">⏳ Documentos enviados em {fData(v.enviado_em)}. Aguarde a análise; você pode reenviar se quiser trocar as fotos.</p>}
      {v?.status === "recusado" && <p className="aviso erro">Verificação recusada{v.motivo ? `: ${v.motivo}` : ""}. Envie de novo.</p>}
      <p className="muted pequeno">Para aparecer na busca, confirmamos que você é você: uma selfie tirada agora e a foto do seu documento. Só a equipe do PetCadernex vê essas fotos.</p>
      <div className="grid2">
        <label className="verif-foto">
          {selfie ? <img src={prev(selfie)!} alt="Selfie" /> : <span>🤳<br />Tirar selfie</span>}
          <input type="file" accept="image/*" capture="user" hidden onChange={(e) => setSelfie(e.target.files?.[0] ?? null)} />
        </label>
        <label className="verif-foto">
          {doc ? <img src={prev(doc)!} alt="Documento" /> : <span>🪪<br />Foto do documento</span>}
          <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => setDoc(e.target.files?.[0] ?? null)} />
        </label>
      </div>
      <p className="muted pequeno">Selfie: rosto inteiro, sem óculos escuros nem boné, em lugar claro. Documento: frente do RG ou CNH, legível.</p>
      <label>Documento<select className="input" value={tipo} onChange={(e) => setTipo(e.target.value)}>
        <option value="rg">RG</option><option value="cnh">CNH</option><option value="outro">Outro com foto</option></select></label>
      {msg && <p className="aviso">{msg}</p>}
      <button className="btn" disabled={!selfie || !doc || enviando} onClick={enviar}>{enviando ? "Enviando..." : "Enviar para verificação"}</button>
    </>
  );
}
