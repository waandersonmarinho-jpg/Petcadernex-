// Atendimento (cuidadora): ficha do cão, código de retirada, GPS ao vivo, fotos, checklist e chat.
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import {
  supabase, Cabecalho, Avatar, StatusBadge, Carregando, Chat, Diario, RastreioAoVivo,
  dataHora, data as fData, TIPOS_SERVICO, CHECKLIST, MODOS_GPS, enviarImagem, erroMsg, ResumoValores, AvaliarCard, NotaCliente, buscarReputacao, type ModoGps,
} from "@petcadernex/shared";
import { useEnvioGps } from "../gpsEnvio";

export default function Atendimento() {
  const { id } = useParams() as { id: string };
  const [ag, setAg] = useState<any>(null);
  const [pets, setPets] = useState<any[]>([]);
  const [saude, setSaude] = useState<any[]>([]);
  const [contato, setContato] = useState<any>(null);
  const [visita, setVisita] = useState<any>(null);
  const [modo, setModo] = useState<ModoGps>("profissional");
  const [codigo, setCodigo] = useState("");
  const [check, setCheck] = useState<Record<string, boolean>>({});
  const [relato, setRelato] = useState("");
  const [concluir, setConcluir] = useState(true);
  const [fotos, setFotos] = useState(0);
  const [aba, setAba] = useState<"ficha" | "chat" | "diario">("ficha");
  const [msg, setMsg] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [rep, setRep] = useState<any>(null);
  const [avaliou, setAvaliou] = useState(false);

  const gps = useEnvioGps(visita?.id ?? null, visita?.modo_gps ?? modo);

  async function carregar() {
    const { data: a } = await supabase.from("agendamentos")
      .select("*, tutor:profiles!agendamentos_tutor_id_fkey(nome, foto_url)").eq("id", id).single();
    setAg(a);
    if (!a) return;
    buscarReputacao([a.tutor_id]).then((r) => setRep(r[a.tutor_id]));
    if (a.status === "concluido") {
      const { data: av } = await supabase.from("avaliacoes_tutor").select("nota").eq("agendamento_id", id).maybeSingle();
      setAvaliou(!!av);
    }
    if (["aceito", "pago", "em_andamento", "concluido"].includes(a.status)) {
      const { data: p } = await supabase.from("pets").select("*").in("id", a.pet_ids);
      setPets(p ?? []);
      const { data: s } = await supabase.from("pet_saude").select("*").in("pet_id", a.pet_ids);
      setSaude(s ?? []);
    }
    if (["pago", "em_andamento", "concluido"].includes(a.status)) {
      const { data: c } = await supabase.rpc("contato_agendamento", { p_id: id });
      setContato(c);
    }
    const { data: v } = await supabase.from("visitas").select("*").eq("agendamento_id", id).is("check_out", null)
      .order("check_in", { ascending: false }).limit(1).maybeSingle();
    setVisita(v);
    if (a.tipo_servico === "hospedagem") setConcluir(new Date(a.fim) <= new Date(Date.now() + 3 * 3600_000));
  }
  useEffect(() => { carregar(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  function posicaoAtual(): Promise<GeolocationPosition | null> {
    return new Promise((ok) => navigator.geolocation.getCurrentPosition(ok, () => ok(null), { enableHighAccuracy: true, timeout: 10000 }));
  }

  async function iniciar() {
    setOcupado(true); setMsg(null);
    const pos = await posicaoAtual();
    const { data, error } = await supabase.rpc("iniciar_visita", {
      p_agendamento: id, p_codigo: codigo, p_lat: pos?.coords.latitude ?? null, p_lng: pos?.coords.longitude ?? null, p_modo_gps: modo,
    });
    setOcupado(false);
    if (error) return setMsg(erroMsg(error));
    if (!data) return setMsg("Código incorreto. Confira com o tutor (máximo de 5 tentativas).");
    setCodigo(""); setCheck({}); setRelato(""); setFotos(0);
    carregar();
  }

  async function enviarFotos(arqs: FileList | null) {
    if (!arqs || !visita) return;
    setOcupado(true);
    try {
      for (const f of Array.from(arqs)) {
        const caminho = await enviarImagem("visitas", id, f);
        const { error } = await supabase.from("midias").insert({ visita_id: visita.id, caminho, tipo: "foto" });
        if (error) throw error;
        setFotos((n) => n + 1);
      }
    } catch (e) { setMsg(erroMsg(e)); } finally { setOcupado(false); }
  }

  async function finalizar() {
    if (!confirm(concluir ? "Finalizar e devolver o cão ao tutor?" : "Encerrar esta visita (o atendimento continua)?")) return;
    setOcupado(true);
    const { error } = await supabase.rpc("finalizar_visita", { p_visita: visita.id, p_checklist: check, p_relato: relato || null, p_concluir: concluir });
    setOcupado(false);
    if (error) return setMsg(erroMsg(error));
    if (concluir) {
      // envia o repasse direto para a chave Pix (CPF) do profissional
      const { data: r } = await supabase.functions.invoke("woovi-repasse");
      setMsg(r?.transferido ? `✅ Serviço finalizado. Pix de R$ ${(r.transferido / 100).toFixed(2).replace(".", ",")} enviado para sua chave.` : r?.error ? `Serviço finalizado. ${r.error}` : "Serviço finalizado.");
    }
    carregar();
  }

  if (!ag) return <Carregando />;
  const podeIniciar = !visita && (ag.status === "pago" || ag.status === "em_andamento");
  const precisaCodigo = ag.status === "pago";

  return (
    <>
      <Cabecalho titulo={TIPOS_SERVICO[ag.tipo_servico]} voltar />
      <div className="card">
        <div className="item">
          <Avatar url={ag.tutor?.foto_url} nome={ag.tutor?.nome} />
          <div className="info"><b>{ag.tutor?.nome} <NotaCliente rep={rep} /></b><span className="muted pequeno">{dataHora(ag.inicio)} → {dataHora(ag.fim)}</span></div>
          <StatusBadge status={ag.status} />
        </div>
        <ResumoValores visao="pro" preco={ag.preco_servico_centavos} taxaCliente={ag.taxa_cliente_centavos}
          taxaApp={ag.taxa_app_centavos} taxaPro={ag.taxa_profissional_centavos} total={ag.valor_centavos} repasse={ag.repasse_centavos} />
        {ag.observacoes && <p className="pequeno">📝 {ag.observacoes}</p>}
        {contato?.endereco && (
          <div className="caixa-info">
            <b>📍 {contato.endereco}</b>
            <div className="linha" style={{ marginTop: 8 }}>
              {contato.lat && <a className="btn sec pequeno" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${contato.lat},${contato.lng}`}>Como chegar</a>}
              {contato.telefone && <a className="btn sec pequeno" target="_blank" rel="noreferrer" href={`https://wa.me/55${contato.telefone.replace(/\D/g, "").replace(/^55/, "")}`}>WhatsApp</a>}
            </div>
          </div>
        )}
        {ag.status === "aceito" && <p className="aviso">⏳ Aguardando o tutor pagar o Pix. O endereço aparece após a confirmação.</p>}
      </div>

      {msg && <p className="aviso erro">{msg}</p>}

      {/* INICIAR: código de retirada + escolha do GPS */}
      {podeIniciar && (
        <div className="card">
          <h2>{precisaCodigo ? "🔐 Retirar o cão" : "Novo check-in"}</h2>
          {precisaCodigo && <>
            <p className="muted">Peça ao tutor o código de 6 números que aparece no app dele.</p>
            <input className="input codigo-input" inputMode="numeric" maxLength={6} placeholder="000000"
              value={codigo} onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))} />
          </>}
          <label style={{ marginTop: 12 }}>Modelo de GPS</label>
          <div className="modo-gps">
            {(Object.keys(MODOS_GPS) as ModoGps[]).map((k) => (
              <button key={k} type="button" className={modo === k ? "ativa" : ""} onClick={() => setModo(k)}>
                <b>{k === "profissional" ? "🛰️ " : "📍 "}{MODOS_GPS[k].nome}</b><span>{MODOS_GPS[k].descricao}</span>
              </button>
            ))}
          </div>
          <button className="btn verde" disabled={ocupado || (precisaCodigo && codigo.length !== 6)} onClick={iniciar}>
            {ocupado ? "Validando..." : precisaCodigo ? "Validar código e iniciar" : "Fazer check-in"}
          </button>
        </div>
      )}

      {/* VISITA EM ANDAMENTO */}
      {visita && (
        <div className="card">
          <div className="linha entre">
            <h2 style={{ margin: 0 }}>Em andamento desde {dataHora(visita.check_in).split(" ")[1]}</h2>
          </div>
          <div className="aviso">
            {gps.erro ? `⚠️ ${gps.erro}` : gps.ultimo ? `🛰️ GPS ativo · precisão ±${Math.round(gps.ultimo.coords.accuracy)} m · ${gps.enviados} pontos enviados${gps.pendentes ? ` · ${gps.pendentes} aguardando internet` : ""}` : "🛰️ Ligando o GPS..."}
            <br /><b>Mantenha o app aberto e a tela ligada durante o passeio</b> para o tutor acompanhar ao vivo.
          </div>
          <RastreioAoVivo visitaId={visita.id} modo={visita.modo_gps} aoVivo meuGps />

          <div className="secao">Fotos ({fotos} enviadas agora)</div>
          <label className="btn sec">📷 Tirar / enviar fotos<input type="file" accept="image/*" capture="environment" multiple hidden onChange={(e) => enviarFotos(e.target.files)} /></label>

          <div className="secao">Checklist</div>
          {CHECKLIST.map((c) => (
            <span key={c.chave} className={`chip ${check[c.chave] ? "sel" : ""}`} onClick={() => setCheck({ ...check, [c.chave]: !check[c.chave] })}>
              {check[c.chave] ? "✔ " : ""}{c.texto}
            </span>
          ))}
          <label style={{ marginTop: 12 }}>Relato para o tutor<textarea className="input" value={relato} onChange={(e) => setRelato(e.target.value)} placeholder="Como foi? Comeu bem, brincou, passeou..." /></label>
          {ag.tipo_servico === "hospedagem" && (
            <label className="check"><input type="checkbox" checked={concluir} onChange={(e) => setConcluir(e.target.checked)} /> Esta é a devolução final do cão</label>
          )}
          <button className="btn" disabled={ocupado} onClick={finalizar}>{concluir ? "✅ Finalizar e devolver" : "Encerrar esta visita"}</button>
        </div>
      )}

      {ag.status === "concluido" && !avaliou && (
        <AvaliarCard titulo={`Como foi com ${ag.tutor?.nome?.split(" ")[0] ?? "o cliente"}?`}
          subtitulo="Sua avaliação ajuda outros profissionais. O cliente vê a nota, mas não vê quem deu cada uma."
          sugestoes={["Pontual na entrega", "Cão bem cuidado", "Educado", "Informações claras", "Cão dócil", "Pagou certinho"]}
          aoEnviar={async (nota, comentario) => {
            const { error } = await supabase.rpc("avaliar_tutor", { p_agendamento: id, p_nota: nota, p_comentario: comentario });
            if (error) throw error;
            setAvaliou(true);
          }} />
      )}
      {ag.status === "concluido" && avaliou && <p className="aviso">⭐ Você já avaliou este cliente. Obrigado!</p>}

      <div className="abas">
        <button className={aba === "ficha" ? "ativa" : ""} onClick={() => setAba("ficha")}>🐶 Ficha</button>
        <button className={aba === "chat" ? "ativa" : ""} onClick={() => setAba("chat")}>💬 Chat</button>
        <button className={aba === "diario" ? "ativa" : ""} onClick={() => setAba("diario")}>📖 Diário</button>
      </div>

      {aba === "ficha" && (pets.length === 0
        ? <p className="muted">A ficha dos cães aparece depois que você aceita o pedido.</p>
        : pets.map((p) => (
          <div key={p.id} className="card">
            <div className="item"><Avatar url={p.foto_url} nome={p.nome} tam={60} />
              <div className="info"><b>{p.nome}</b><span className="muted pequeno">{[p.raca, p.porte, p.sexo === "femea" ? "Fêmea" : "Macho", p.peso_kg && `${p.peso_kg} kg`, p.castrado && "castrado"].filter(Boolean).join(" · ")}</span></div></div>
            {p.rotina && <p><b>Rotina:</b> {p.rotina}</p>}
            {p.comportamento && <p><b>Comportamento:</b> {p.comportamento}</p>}
            {p.veterinario && <p><b>Veterinário:</b> {p.veterinario}</p>}
            {saude.filter((s) => s.pet_id === p.id).map((s) => (
              <p key={s.id} className="pequeno">• <b>{s.tipo}</b>: {s.descricao}{s.dose ? ` · ${s.dose}` : ""}{s.horario ? ` · ${s.horario}` : ""}{s.proxima ? ` · próxima ${fData(s.proxima)}` : ""}</p>
            ))}
          </div>
        )))}
      {aba === "chat" && <Chat agendamentoId={id} bloqueado={ag.status === "concluido"} />}
      {aba === "diario" && <Diario agendamentoId={id} mostrarMapaAoVivo={false} />}

      {["aceito", "pago"].includes(ag.status) && (
        <button className="btn perigo" onClick={async () => {
          if (!confirm("Cancelar este atendimento? Isso afeta sua reputação.")) return;
          const { error } = await supabase.rpc("cancelar_agendamento", { p_id: id });
          if (error) setMsg(erroMsg(error)); else carregar();
        }}>Cancelar atendimento</button>
      )}
    </>
  );
}
