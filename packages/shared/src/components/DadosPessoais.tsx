// Formulário de dados pessoais e endereço (usado nos dois apps)
import { useEffect, useState, type FormEvent } from "react";
import { supabase, enviarImagem, urlPublica, erroMsg } from "../supabase";
import { useAuth } from "../auth";
import { soDigitos } from "../format";
import { Avatar } from "./Layout";

type Dados = {
  telefone: string; cpf: string; cep: string; logradouro: string; numero: string; complemento: string;
  bairro: string; cidade: string; uf: string; lat: number | null; lng: number | null;
};
const vazio: Dados = { telefone: "", cpf: "", cep: "", logradouro: "", numero: "", complemento: "", bairro: "", cidade: "", uf: "", lat: null, lng: null };

export function DadosPessoais({ textoLocal }: { textoLocal: string }) {
  const { perfil, recarregarPerfil } = useAuth();
  const [nome, setNome] = useState(perfil?.nome ?? "");
  const [d, setD] = useState<Dados>(vazio);
  const [msg, setMsg] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!perfil) return;
    supabase.from("dados_privados").select("*").eq("id", perfil.id).single().then(({ data }) => {
      if (data) setD({ ...vazio, ...Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v ?? (k === "lat" || k === "lng" ? null : "")])) } as Dados);
    });
  }, [perfil]);

  const set = (k: keyof Dados, v: any) => setD((x) => ({ ...x, [k]: v }));

  async function buscarCep(cep: string) {
    const c = soDigitos(cep);
    if (c.length !== 8) return;
    try {
      const r = await fetch(`https://viacep.com.br/ws/${c}/json/`).then((x) => x.json());
      if (!r.erro) setD((x) => ({ ...x, logradouro: r.logradouro, bairro: r.bairro, cidade: r.localidade, uf: r.uf }));
    } catch { /* sem internet */ }
  }

  function usarGps() {
    setMsg("Obtendo localização...");
    navigator.geolocation.getCurrentPosition(
      (p) => { setD((x) => ({ ...x, lat: p.coords.latitude, lng: p.coords.longitude })); setMsg("Localização capturada ✔ Toque em Salvar."); },
      () => setMsg("Não foi possível obter a localização. Permita o acesso ao GPS."),
      { enableHighAccuracy: true, timeout: 15000 });
  }

  async function localizarEndereco() {
    const q = [d.logradouro, d.numero, d.cidade, d.uf, "Brasil"].filter(Boolean).join(", ");
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`).then((x) => x.json());
      if (r[0]) { setD((x) => ({ ...x, lat: +r[0].lat, lng: +r[0].lon })); setMsg("Endereço localizado no mapa ✔ Toque em Salvar."); }
      else setMsg("Endereço não encontrado. Use o botão do GPS.");
    } catch { setMsg("Falha ao localizar o endereço."); }
  }

  async function trocarFoto(arq?: File) {
    if (!arq || !perfil) return;
    try {
      const caminho = await enviarImagem("publico", perfil.id, arq);
      await supabase.from("profiles").update({ foto_url: urlPublica(caminho) }).eq("id", perfil.id);
      await recarregarPerfil();
    } catch (e) { setMsg(erroMsg(e)); }
  }

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!perfil) return;
    setSalvando(true); setMsg(null);
    try {
      const r1 = await supabase.from("profiles").update({ nome }).eq("id", perfil.id);
      if (r1.error) throw r1.error;
      const r2 = await supabase.from("dados_privados").update({ ...d, cpf: soDigitos(d.cpf), cep: soDigitos(d.cep), updated_at: new Date().toISOString() }).eq("id", perfil.id);
      if (r2.error) throw r2.error;
      await recarregarPerfil();
      setMsg("Dados salvos ✔");
    } catch (err) { setMsg(erroMsg(err)); } finally { setSalvando(false); }
  }

  return (
    <form className="card form" onSubmit={salvar}>
      <div className="linha">
        <Avatar url={perfil?.foto_url} nome={perfil?.nome} tam={64} />
        <label className="btn sec pequeno">Trocar foto<input type="file" accept="image/*" hidden onChange={(e) => trocarFoto(e.target.files?.[0])} /></label>
      </div>
      <label>Nome<input className="input" value={nome} onChange={(e) => setNome(e.target.value)} required /></label>
      <div className="grid2">
        <label>Celular (WhatsApp)<input className="input" inputMode="tel" value={d.telefone} onChange={(e) => set("telefone", e.target.value)} placeholder="(11) 99999-9999" /></label>
        <label>CPF<input className="input" inputMode="numeric" value={d.cpf} onChange={(e) => set("cpf", e.target.value)} placeholder="Para o Pix" /></label>
      </div>
      <label>CEP<input className="input" inputMode="numeric" value={d.cep} onChange={(e) => { set("cep", e.target.value); buscarCep(e.target.value); }} /></label>
      <label>Rua<input className="input" value={d.logradouro} onChange={(e) => set("logradouro", e.target.value)} /></label>
      <div className="grid2">
        <label>Número<input className="input" value={d.numero} onChange={(e) => set("numero", e.target.value)} /></label>
        <label>Complemento<input className="input" value={d.complemento} onChange={(e) => set("complemento", e.target.value)} /></label>
      </div>
      <div className="grid3">
        <label>Bairro<input className="input" value={d.bairro} onChange={(e) => set("bairro", e.target.value)} /></label>
        <label>Cidade<input className="input" value={d.cidade} onChange={(e) => set("cidade", e.target.value)} /></label>
        <label>UF<input className="input" maxLength={2} value={d.uf} onChange={(e) => set("uf", e.target.value.toUpperCase())} /></label>
      </div>
      <div className="caixa-info">
        <b>📍 {textoLocal}</b>
        <p className="muted pequeno">{d.lat != null ? `Localização salva (${d.lat.toFixed(4)}, ${d.lng!.toFixed(4)})` : "Ainda sem localização."}</p>
        <div className="linha">
          <button type="button" className="btn sec pequeno" onClick={usarGps}>Usar meu GPS</button>
          <button type="button" className="btn sec pequeno" onClick={localizarEndereco}>Localizar pelo endereço</button>
        </div>
      </div>
      {msg && <p className="aviso">{msg}</p>}
      <button className="btn" disabled={salvando}>{salvando ? "Salvando..." : "Salvar"}</button>
    </form>
  );
}
