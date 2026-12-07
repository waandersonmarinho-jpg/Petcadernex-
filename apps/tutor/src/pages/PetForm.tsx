import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase, useAuth, Cabecalho, Avatar, enviarImagem, urlPublica, erroMsg, data as fData } from "@petcadernex/shared";

const vazio = { nome: "", raca: "", porte: "medio", nascimento: "", peso_kg: "", sexo: "macho", castrado: false,
  foto_url: "", comportamento: "", rotina: "", veterinario: "" };
const TIPOS_SAUDE: Record<string, string> = { vacina: "💉 Vacina", remedio: "💊 Remédio", alergia: "⚠️ Alergia", vermifugo: "🪱 Vermífugo", outro: "📝 Outro" };

export default function PetForm() {
  const { id } = useParams();
  const novo = id === "novo";
  const { perfil } = useAuth();
  const nav = useNavigate();
  const [pet, setPet] = useState<any>(vazio);
  const [saude, setSaude] = useState<any[]>([]);
  const [item, setItem] = useState({ tipo: "vacina", descricao: "", dose: "", horario: "", data: "", proxima: "" });
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (novo) return;
    supabase.from("pets").select("*").eq("id", id).single().then(({ data }) => data && setPet({ ...vazio, ...data, peso_kg: data.peso_kg ?? "", nascimento: data.nascimento ?? "" }));
    supabase.from("pet_saude").select("*").eq("pet_id", id).order("created_at").then(({ data }) => setSaude(data ?? []));
  }, [id, novo]);

  const set = (k: string, v: any) => setPet((p: any) => ({ ...p, [k]: v }));

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!perfil) return;
    const dados = { ...pet, tutor_id: perfil.id, peso_kg: pet.peso_kg === "" ? null : Number(pet.peso_kg), nascimento: pet.nascimento || null };
    delete dados.id; delete dados.created_at;
    const r = novo ? await supabase.from("pets").insert(dados).select().single()
                   : await supabase.from("pets").update(dados).eq("id", id).select().single();
    if (r.error) return setMsg(erroMsg(r.error));
    if (novo) nav(`/pets/${r.data.id}`, { replace: true });
    else setMsg("Salvo ✔");
  }

  async function foto(arq?: File) {
    if (!arq || !perfil) return;
    try { set("foto_url", urlPublica(await enviarImagem("publico", perfil.id, arq))); }
    catch (e) { setMsg(erroMsg(e)); }
  }

  async function addSaude() {
    if (!item.descricao.trim() || novo) return;
    const { data, error } = await supabase.from("pet_saude").insert({ ...item, pet_id: id, data: item.data || null, proxima: item.proxima || null }).select().single();
    if (error) return setMsg(erroMsg(error));
    setSaude([...saude, data]);
    setItem({ ...item, descricao: "", dose: "", horario: "", data: "", proxima: "" });
  }

  async function removerSaude(sid: string) {
    await supabase.from("pet_saude").delete().eq("id", sid);
    setSaude(saude.filter((s) => s.id !== sid));
  }

  async function excluir() {
    if (!confirm(`Excluir ${pet.nome}?`)) return;
    const { error } = await supabase.from("pets").delete().eq("id", id);
    if (error) return setMsg("Não é possível excluir um cão com agendamentos.");
    nav("/");
  }

  return (
    <>
      <Cabecalho titulo={novo ? "Novo cão" : pet.nome || "Cão"} voltar />
      <form className="card form" onSubmit={salvar}>
        <div className="linha">
          <Avatar url={pet.foto_url} nome={pet.nome} tam={72} />
          <label className="btn sec pequeno">📷 Foto<input type="file" accept="image/*" hidden onChange={(e) => foto(e.target.files?.[0])} /></label>
        </div>
        <label>Nome<input className="input" value={pet.nome} onChange={(e) => set("nome", e.target.value)} required /></label>
        <div className="grid2">
          <label>Raça<input className="input" value={pet.raca ?? ""} onChange={(e) => set("raca", e.target.value)} placeholder="SRD, Labrador..." /></label>
          <label>Porte
            <select className="input" value={pet.porte ?? "medio"} onChange={(e) => set("porte", e.target.value)}>
              <option value="mini">Mini</option><option value="pequeno">Pequeno</option><option value="medio">Médio</option>
              <option value="grande">Grande</option><option value="gigante">Gigante</option>
            </select>
          </label>
          <label>Nascimento<input className="input" type="date" value={pet.nascimento} onChange={(e) => set("nascimento", e.target.value)} /></label>
          <label>Peso (kg)<input className="input" inputMode="decimal" value={pet.peso_kg} onChange={(e) => set("peso_kg", e.target.value.replace(",", "."))} /></label>
          <label>Sexo
            <select className="input" value={pet.sexo ?? "macho"} onChange={(e) => set("sexo", e.target.value)}>
              <option value="macho">Macho</option><option value="femea">Fêmea</option>
            </select>
          </label>
          <label className="check" style={{ marginTop: 26 }}><input type="checkbox" checked={!!pet.castrado} onChange={(e) => set("castrado", e.target.checked)} /> Castrado</label>
        </div>
        <label>Rotina (comida, passeios, horários)<textarea className="input" value={pet.rotina ?? ""} onChange={(e) => set("rotina", e.target.value)} /></label>
        <label>Comportamento (medos, outros cães, cuidados)<textarea className="input" value={pet.comportamento ?? ""} onChange={(e) => set("comportamento", e.target.value)} /></label>
        <label>Veterinário (nome e telefone)<input className="input" value={pet.veterinario ?? ""} onChange={(e) => set("veterinario", e.target.value)} /></label>
        {msg && <p className="aviso">{msg}</p>}
        <button className="btn">Salvar</button>
      </form>

      {!novo && (
        <>
          <div className="secao">Saúde: vacinas, remédios e alergias</div>
          {saude.map((s) => (
            <div key={s.id} className="card item">
              <div className="info">
                <b>{TIPOS_SAUDE[s.tipo]} · {s.descricao}</b>
                <span className="muted pequeno">
                  {[s.dose && `Dose: ${s.dose}`, s.horario && `Horário: ${s.horario}`, s.data && `Em ${fData(s.data)}`, s.proxima && `Próxima: ${fData(s.proxima)}`].filter(Boolean).join(" · ")}
                </span>
              </div>
              <button className="btn perigo pequeno" onClick={() => removerSaude(s.id)}>✕</button>
            </div>
          ))}
          <div className="card form">
            <div className="grid2">
              <label>Tipo<select className="input" value={item.tipo} onChange={(e) => setItem({ ...item, tipo: e.target.value })}>
                {Object.entries(TIPOS_SAUDE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select></label>
              <label>Descrição<input className="input" value={item.descricao} onChange={(e) => setItem({ ...item, descricao: e.target.value })} placeholder="V10, Antirrábica..." /></label>
              <label>Dose<input className="input" value={item.dose} onChange={(e) => setItem({ ...item, dose: e.target.value })} /></label>
              <label>Horário<input className="input" value={item.horario} onChange={(e) => setItem({ ...item, horario: e.target.value })} placeholder="8h e 20h" /></label>
              <label>Data<input className="input" type="date" value={item.data} onChange={(e) => setItem({ ...item, data: e.target.value })} /></label>
              <label>Próxima dose<input className="input" type="date" value={item.proxima} onChange={(e) => setItem({ ...item, proxima: e.target.value })} /></label>
            </div>
            <button type="button" className="btn sec" onClick={addSaude}>+ Adicionar</button>
          </div>
          <button className="btn perigo" onClick={excluir}>Excluir cão</button>
        </>
      )}
    </>
  );
}
