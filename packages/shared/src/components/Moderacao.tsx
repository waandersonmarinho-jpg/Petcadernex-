// Painel do moderador: números do app, mapa dos profissionais, verificações,
// usuários (suspender, verificar, excluir), atendimentos, avaliações, taxas e histórico.
import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { supabase, erroMsg } from "../supabase";
import { reais, dataHora, CATEGORIAS, TIPOS_SERVICO, STATUS } from "../format";
import { MapaBase, iconeFoto, iconeBolinha } from "./Mapa";

export function useEhModerador() {
  const [sim, setSim] = useState(false);
  useEffect(() => { supabase.rpc("eh_moderador").then(({ data }) => setSim(!!data)); }, []);
  return sim;
}

type Aba = "painel" | "mapa" | "verif" | "usuarios" | "atend" | "aval" | "suporte" | "erros" | "seguranca" | "backup" | "taxas" | "hist";
const ABAS: [Aba, string][] = [["painel", "📊 Números"], ["mapa", "🗺️ Mapa"], ["verif", "🤳 Verificações"], ["usuarios", "👥 Usuários"],
  ["atend", "📅 Atendimentos"], ["aval", "⭐ Avaliações"], ["suporte", "🆘 Suporte"], ["erros", "🐞 Erros"],
  ["seguranca", "🔒 Segurança"], ["backup", "💾 Backup"], ["taxas", "💲 Taxas"], ["hist", "📜 Histórico"]];

export function Moderacao() {
  const eh = useEhModerador();
  const [aba, setAba] = useState<Aba>("painel");
  if (!eh) return <div className="card vazio"><div className="ic">🛡️</div><p>Área só para moderadores.</p></div>;
  return (
    <>
      <h1>🛡️ Moderação</h1>
      <div className="mod-abas">{ABAS.map(([k, t]) => <button key={k} className={aba === k ? "ativa" : ""} onClick={() => setAba(k)}>{t}</button>)}</div>
      {aba === "painel" && <Painel ir={setAba} />}
      {aba === "mapa" && <MapaProfissionais />}
      {aba === "verif" && <Verificacoes />}
      {aba === "usuarios" && <Usuarios />}
      {aba === "atend" && <Atendimentos />}
      {aba === "aval" && <Avaliacoes />}
      {aba === "suporte" && <SuporteMod />}
      {aba === "erros" && <Erros />}
      {aba === "seguranca" && <Seguranca />}
      {aba === "backup" && <Backup />}
      {aba === "taxas" && <Taxas />}
      {aba === "hist" && <Historico />}
    </>
  );
}

function Painel({ ir }: { ir: (a: Aba) => void }) {
  const [d, setD] = useState<any>(null);
  const [msg, setMsg] = useState<string | null>(null);
  async function carregar() {
    const { data, error } = await supabase.rpc("mod_painel");
    if (error) setMsg(erroMsg(error)); else setD(data);
  }
  useEffect(() => { carregar(); const t = setInterval(carregar, 30000); return () => clearInterval(t); }, []);
  if (msg) return <p className="aviso erro">{msg}</p>;
  if (!d) return <div className="spinner" />;
  const C = ({ n, t, cor, onClick }: { n: any; t: string; cor?: string; onClick?: () => void }) => (
    <button className="mod-num" onClick={onClick} style={cor ? { borderColor: cor } : undefined}><b style={cor ? { color: cor } : undefined}>{n}</b><span>{t}</span></button>
  );
  return (
    <>
      <div className="secao">Pessoas</div>
      <div className="mod-grade">
        <C n={d.tutores} t="Clientes (tutores)" onClick={() => ir("usuarios")} />
        <C n={d.profissionais} t="Profissionais" onClick={() => ir("usuarios")} />
        <C n={d.dog_walkers} t="Dog walkers" />
        <C n={d.pet_sitters} t="Pet sitters" />
        <C n={d.disponiveis} t="Disponíveis (verificados e ativos)" cor="#16A34A" onClick={() => ir("mapa")} />
        <C n={d.online_agora} t="Online agora" cor="#16A34A" onClick={() => ir("mapa")} />
        <C n={d.verif_pendentes} t="Verificações pendentes" cor={d.verif_pendentes ? "#D97706" : undefined} onClick={() => ir("verif")} />
        <C n={d.suspensos} t="Suspensos" />
        <C n={d.pets} t="Pets cadastrados" />
        <C n={d.novos_7_dias} t="Novos (7 dias)" />
      </div>
      <div className="secao">Atendimentos e dinheiro</div>
      <div className="mod-grade">
        <C n={d.agendamentos} t="Agendamentos (total)" onClick={() => ir("atend")} />
        <C n={d.agend_hoje} t="Para hoje" />
        <C n={d.em_andamento} t="Em andamento" />
        <C n={d.disputas} t="Em disputa" cor={d.disputas ? "#B91C1C" : undefined} onClick={() => ir("atend")} />
        <C n={reais(d.pago_total)} t="Pago pelos clientes" />
        <C n={reais(d.receita_plataforma)} t="Receita da plataforma" cor="#1E5BB8" />
        <C n={d.repasses_erro} t="Repasses com erro" cor={d.repasses_erro ? "#B91C1C" : undefined} onClick={() => ir("atend")} />
      </div>
      <p className="muted pequeno">Atualiza sozinho a cada 30 segundos.</p>
    </>
  );
}

function MapaProfissionais() {
  const [lista, setLista] = useState<any[]>([]);
  const [filtro, setFiltro] = useState<"todos" | "dog_walker" | "pet_sitter" | "online">("todos");
  const [centro, setCentro] = useState<[number, number] | null>(null);
  const grupo = useRef<L.LayerGroup | null>(null);
  const mapa = useRef<L.Map | null>(null);

  async function carregar() {
    const { data } = await supabase.rpc("mod_mapa");
    const l = (data as any[]) ?? [];
    setLista(l);
    if (!centro) {
      const p = l.find((x) => x.on_lat ?? x.base_lat);
      setCentro(p ? [p.on_lat ?? p.base_lat, p.on_lng ?? p.base_lng] : [-15.78, -47.93]);
    }
  }
  useEffect(() => { carregar(); const t = setInterval(carregar, 20000); return () => clearInterval(t); }, []); // eslint-disable-line

  const vis = lista.filter((c) => filtro === "todos" ? true : filtro === "online" ? c.online : c.categorias?.includes(filtro));

  useEffect(() => {
    const g = grupo.current; if (!g) return;
    g.clearLayers();
    const pts: L.LatLng[] = [];
    vis.forEach((c) => {
      const info = `<b>${c.nome}</b><br>${(c.categorias ?? []).map((k: string) => CATEGORIAS[k]).join(" · ")}<br>` +
        `${c.verificada ? "✅ verificado" : "⏳ não verificado"}${c.suspenso ? " · 🚫 suspenso" : ""}${!c.ativa ? " · pausado" : ""}<br>` +
        `⭐ ${Number(c.nota_media).toFixed(1)} · raio ${c.raio_km} km<br>${c.bairro ?? ""} ${c.cidade ?? ""}${c.telefone ? `<br>📞 ${c.telefone}` : ""}`;
      if (c.base_lat != null) {
        L.circle([c.base_lat, c.base_lng], { radius: Number(c.raio_km) * 1000, color: "#1E5BB8", weight: 1, fillOpacity: 0.04 }).addTo(g);
        L.marker([c.base_lat, c.base_lng], { icon: iconeBolinha(c.suspenso ? "#9CA3AF" : "#1E5BB8", 14) }).bindPopup(info + "<br><i>Base de atendimento</i>").addTo(g);
        pts.push(L.latLng(c.base_lat, c.base_lng));
      }
      if (c.online && c.on_lat != null) {
        L.marker([c.on_lat, c.on_lng], { icon: iconeFoto(c.foto_url, true), zIndexOffset: 500 })
          .bindPopup(info + `<br><b style="color:#16A34A">● Online agora</b> (${dataHora(c.visto_em)})`).addTo(g);
        pts.push(L.latLng(c.on_lat, c.on_lng));
      }
    });
    if (pts.length && mapa.current) mapa.current.fitBounds(L.latLngBounds(pts).pad(0.3), { maxZoom: 15 });
  }, [lista, filtro]); // eslint-disable-line

  return (
    <>
      <div className="seg">
        {([["todos", "Todos"], ["dog_walker", "Dog walkers"], ["pet_sitter", "Pet sitters"], ["online", "Online"]] as const).map(([k, t]) =>
          <button key={k} className={filtro === k ? "ativa" : ""} onClick={() => setFiltro(k)}>{t}</button>)}
      </div>
      {centro && (
        <MapaBase centro={centro} zoom={12} altura="55dvh" aoCriar={(m) => {
          mapa.current = m; grupo.current = L.layerGroup().addTo(m); setLista((x) => [...x]);
          return () => { grupo.current = null; mapa.current = null; };
        }} />
      )}
      <p className="muted pequeno">🔵 base de atendimento (endereço exato, com o raio) · 🟢 foto = posição ao vivo de quem está online. {vis.length} profissional(is) · {vis.filter((c) => c.base_lat == null).length} sem endereço cadastrado.</p>
      {vis.map((c) => (
        <div key={c.id} className="card item">
          <div className="info"><b>{c.nome} {c.online && <span className="badge verde">● online</span>}</b>
            <span className="pequeno">{(c.categorias ?? []).map((k: string) => CATEGORIAS[k]).join(" · ")} · {c.verificada ? "✅ verificado" : "⏳ não verificado"}{c.suspenso ? " · 🚫 suspenso" : ""} · {c.cidade ?? "sem endereço"}</span></div>
        </div>
      ))}
    </>
  );
}

function Verificacoes() {
  const [status, setStatus] = useState("pendente");
  const [lista, setLista] = useState<any[] | null>(null);
  const [fotos, setFotos] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);

  async function carregar() {
    const { data, error } = await supabase.rpc("mod_verificacoes", { p_status: status });
    if (error) return setMsg(erroMsg(error));
    setLista(data ?? []);
    const urls: Record<string, string> = {};
    for (const v of data ?? []) {
      for (const k of ["selfie_caminho", "documento_caminho"]) {
        const { data: u } = await supabase.storage.from("documentos").createSignedUrl(v[k], 600);
        if (u) urls[v[k]] = u.signedUrl;
      }
    }
    setFotos(urls);
  }
  useEffect(() => { setLista(null); carregar(); }, [status]); // eslint-disable-line

  async function decidir(id: string, aprovar: boolean) {
    let motivo: string | null = null;
    if (!aprovar) { motivo = prompt("Motivo da recusa (o profissional vai ver):"); if (motivo === null) return; }
    const { error } = await supabase.rpc("mod_decidir_verificacao", { p_id: id, p_aprovar: aprovar, p_motivo: motivo });
    setMsg(error ? erroMsg(error) : aprovar ? "Aprovado ✔ O profissional já aparece na busca." : "Recusado. O profissional verá o motivo.");
    carregar();
  }

  return (
    <>
      <div className="seg">{[["pendente", "Pendentes"], ["aprovado", "Aprovadas"], ["recusado", "Recusadas"]].map(([k, t]) =>
        <button key={k} className={status === k ? "ativa" : ""} onClick={() => setStatus(k)}>{t}</button>)}</div>
      {msg && <p className="aviso">{msg}</p>}
      {!lista ? <div className="spinner" /> : lista.length === 0 ? <div className="card vazio"><p>Nada aqui.</p></div> : lista.map((v) => (
        <div key={v.profile_id} className="card">
          <b>{v.nome}</b><p className="muted pequeno">{v.email} · {v.tipo_documento.toUpperCase()} · enviado {dataHora(v.enviado_em)}</p>
          <div className="grid2">
            <a href={fotos[v.selfie_caminho]} target="_blank" rel="noreferrer"><img className="mod-foto" src={fotos[v.selfie_caminho]} alt="Selfie" /></a>
            <a href={fotos[v.documento_caminho]} target="_blank" rel="noreferrer"><img className="mod-foto" src={fotos[v.documento_caminho]} alt="Documento" /></a>
          </div>
          <p className="muted pequeno">Compare o rosto da selfie com a foto do documento e confira se o nome bate com o cadastro.</p>
          {v.motivo && <p className="aviso erro">Motivo: {v.motivo}</p>}
          {v.status !== "aprovado" && <button className="btn" onClick={() => decidir(v.profile_id, true)}>✅ Aprovar</button>}
          {v.status !== "recusado" && <button className="btn sec" onClick={() => decidir(v.profile_id, false)}>❌ Recusar</button>}
        </div>
      ))}
    </>
  );
}

function Usuarios() {
  const [busca, setBusca] = useState("");
  const [tipo, setTipo] = useState<string | null>(null);
  const [lista, setLista] = useState<any[] | null>(null);
  const [aberto, setAberto] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function carregar() {
    const { data, error } = await supabase.rpc("mod_usuarios", { p_busca: busca || null, p_tipo: tipo });
    if (error) setMsg(erroMsg(error)); else setLista(data ?? []);
  }
  useEffect(() => { const t = setTimeout(carregar, 300); return () => clearTimeout(t); }, [busca, tipo]); // eslint-disable-line

  async function acao(fn: string, args: any, ok: string) {
    setMsg(null);
    const { error } = await supabase.rpc(fn, args);
    setMsg(error ? erroMsg(error) : ok); carregar();
  }
  async function suspender(u: any) {
    const dias = prompt("Suspender por quantos dias? (0 = sem prazo)", "7"); if (dias === null) return;
    const motivo = prompt("Motivo (o usuário vai ver):", ""); if (motivo === null) return;
    acao("mod_suspender", { p_id: u.id, p_dias: parseInt(dias) || 0, p_motivo: motivo }, `${u.nome} suspenso.`);
  }
  async function excluir(u: any) {
    const c = prompt(`Excluir DEFINITIVAMENTE a conta de ${u.nome} (${u.email})?\\nOs dados pessoais serão apagados. Digite EXCLUIR:`);
    if (c !== "EXCLUIR") return;
    const { data, error } = await supabase.functions.invoke("excluir-conta", { body: { confirmacao: "EXCLUIR", usuario_id: u.id } });
    let m = data?.error ?? error?.message;
    try { m = (await (error as any)?.context?.json())?.error ?? m; } catch { /* ignore */ }
    setMsg(data?.ok ? `Conta de ${u.nome} excluída.` : m ?? "Não foi possível excluir."); carregar();
  }

  return (
    <>
      <input className="input" placeholder="Buscar por nome, e-mail ou telefone" value={busca} onChange={(e) => setBusca(e.target.value)} />
      <div className="seg">{[[null, "Todos"], ["tutor", "Clientes"], ["cuidadora", "Profissionais"]].map(([k, t]) =>
        <button key={String(k)} className={tipo === k ? "ativa" : ""} onClick={() => setTipo(k)}>{t}</button>)}</div>
      {msg && <p className="aviso">{msg}</p>}
      {!lista ? <div className="spinner" /> : <p className="muted pequeno">{lista.length} conta(s)</p>}
      {lista?.map((u) => {
        const suspenso = u.suspenso_ate && new Date(u.suspenso_ate) > new Date();
        return (
          <div key={u.id} className="card">
            <div className="item clicavel" onClick={() => setAberto(aberto === u.id ? null : u.id)}>
              <div className="info">
                <b>{u.nome || "(sem nome)"} {u.moderador && <span className="badge azul">🛡️ moderador</span>} {suspenso && <span className="badge vermelho">suspenso</span>}</b>
                <span className="pequeno">{u.tipo === "tutor" ? "Cliente" : "Profissional"} · {u.email}{u.cidade ? ` · ${u.cidade}` : ""}</span>
                <span className="pequeno muted">Desde {dataHora(u.criado_em)} · {u.agendamentos} atendimento(s){u.tipo === "cuidadora" ? ` · ${u.verificada ? "✅ verificado" : "⏳ não verificado"} · ⭐ ${Number(u.nota ?? 0).toFixed(1)}` : ""}</span>
              </div>
              <span>{aberto === u.id ? "▲" : "▼"}</span>
            </div>
            {aberto === u.id && (
              <div className="mod-acoes">
                {u.telefone && <a className="btn sec pequeno" href={`https://wa.me/55${u.telefone.replace(/\D/g, "").replace(/^55/, "")}`} target="_blank" rel="noreferrer">💬 WhatsApp</a>}
                {u.tipo === "cuidadora" && (u.verificada
                  ? <button className="btn sec pequeno" onClick={() => acao("mod_definir_verificada", { p_id: u.id, p_sim: false }, "Selo de verificado removido.")}>Tirar verificado</button>
                  : <button className="btn pequeno" onClick={() => acao("mod_definir_verificada", { p_id: u.id, p_sim: true }, `${u.nome} verificado ✔`)}>✅ Marcar como verificado</button>)}
                {suspenso
                  ? <button className="btn pequeno" onClick={() => acao("mod_reativar", { p_id: u.id }, `${u.nome} reativado.`)}>Reativar conta</button>
                  : <button className="btn sec pequeno" onClick={() => suspender(u)}>🚫 Suspender</button>}
                {suspenso && u.suspenso_motivo && <p className="pequeno muted">Motivo: {u.suspenso_motivo}</p>}
                <button className="btn sec pequeno" onClick={() => acao("mod_definir_moderador", { p_id: u.id, p_sim: !u.moderador }, u.moderador ? "Não é mais moderador." : `${u.nome} agora é moderador.`)}>
                  {u.moderador ? "Tirar moderador" : "🛡️ Tornar moderador"}</button>
                <button className="btn perigo pequeno" onClick={() => excluir(u)}>🗑️ Excluir conta</button>
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}

function Atendimentos() {
  const [status, setStatus] = useState<string | null>(null);
  const [lista, setLista] = useState<any[] | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  async function carregar() {
    const { data, error } = await supabase.rpc("mod_agendamentos", { p_status: status });
    if (error) setMsg(erroMsg(error)); else setLista(data ?? []);
  }
  useEffect(() => { setLista(null); carregar(); }, [status]); // eslint-disable-line
  async function cancelar(a: any) {
    const motivo = prompt("Cancelar este atendimento? Motivo:"); if (motivo === null) return;
    const { error } = await supabase.rpc("mod_cancelar_agendamento", { p_id: a.id, p_motivo: motivo });
    setMsg(error ? erroMsg(error) : "Cancelado. Se já estava pago, faça o estorno do Pix ao cliente pela Woovi."); carregar();
  }
  return (
    <>
      <div className="seg">{[[null, "Todos"], ["pendente", "Pendentes"], ["pago", "Pagos"], ["em_andamento", "Andamento"], ["disputa", "Disputa"], ["concluido", "Concluídos"]].map(([k, t]) =>
        <button key={String(k)} className={status === k ? "ativa" : ""} onClick={() => setStatus(k)}>{t}</button>)}</div>
      {msg && <p className="aviso">{msg}</p>}
      {!lista ? <div className="spinner" /> : lista.length === 0 ? <div className="card vazio"><p>Nenhum atendimento.</p></div> : lista.map((a) => (
        <div key={a.id} className="card">
          <b>{TIPOS_SERVICO[a.tipo_servico] ?? a.tipo_servico} · {reais(a.valor_centavos)}</b>
          <p className="pequeno">{dataHora(a.inicio)} · <span className="badge" style={{ background: STATUS[a.status]?.cor }}>{STATUS[a.status]?.texto ?? a.status}</span></p>
          <p className="pequeno muted">Cliente: {a.tutor} · Profissional: {a.profissional}</p>
          <p className="pequeno muted">Pix: {a.pag_status ?? "—"} · Repasse: {a.repasse_status ?? "—"} ({reais(a.repasse_centavos)}){a.repasse_erro ? ` · erro: ${a.repasse_erro}` : ""}</p>
          {!["concluido", "cancelado"].includes(a.status) && <button className="btn sec pequeno" onClick={() => cancelar(a)}>Cancelar atendimento</button>}
        </div>
      ))}
    </>
  );
}

function Avaliacoes() {
  const [lista, setLista] = useState<any[] | null>(null);
  async function carregar() { const { data } = await supabase.rpc("mod_avaliacoes"); setLista(data ?? []); }
  useEffect(() => { carregar(); }, []);
  async function ocultar(a: any) {
    if (!confirm("Apagar o texto deste comentário? A nota continua.")) return;
    await supabase.rpc("mod_ocultar_comentario", { p_agendamento: a.agendamento_id, p_direcao: a.direcao }); carregar();
  }
  if (!lista) return <div className="spinner" />;
  if (!lista.length) return <div className="card vazio"><p>Nenhuma avaliação ainda.</p></div>;
  return <>{lista.map((a) => (
    <div key={a.agendamento_id + a.direcao} className="card">
      <b>{"★".repeat(a.nota)}{"☆".repeat(5 - a.nota)}</b> <span className="pequeno muted">{a.direcao} · {dataHora(a.criado_em)}</span>
      <p className="pequeno">{a.autor} → {a.avaliado}</p>
      {a.comentario && <p>“{a.comentario}”</p>}
      {a.comentario && !a.comentario.startsWith("(comentário removido") && <button className="btn sec pequeno" onClick={() => ocultar(a)}>Apagar comentário</button>}
    </div>
  ))}</>;
}

function Taxas() {
  const [t, setT] = useState<any>(null);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { supabase.from("taxas").select("*").single().then(({ data }) => setT(data)); }, []);
  if (!t) return <div className="spinner" />;
  const campo = (k: string, rot: string, centavos = false) => (
    <label key={k}>{rot}
      <input className="input" inputMode="decimal" value={centavos ? (t[k] / 100).toFixed(2).replace(".", ",") : String(t[k]).replace(".", ",")}
        onChange={(e) => { const v = parseFloat(e.target.value.replace(",", ".")) || 0; setT({ ...t, [k]: centavos ? Math.round(v * 100) : v }); }} />
    </label>
  );
  async function salvar() {
    const { error } = await supabase.rpc("mod_salvar_taxas", { p: t });
    setMsg(error ? erroMsg(error) : "Taxas salvas ✔ Valem para os próximos pedidos.");
  }
  return (
    <div className="card form">
      {campo("taxa_app_centavos", "Taxa do app por pedido (R$, paga pelo cliente)", true)}
      {campo("taxa_cliente_percent", "Taxa do cliente (%)")}
      {campo("taxa_profissional_percent", "Taxa do profissional (%)")}
      {campo("preco_minimo_centavos", "Preço mínimo de qualquer serviço (R$)", true)}
      {campo("passeio_preco_padrao_centavos", "Passeio padrão (R$)", true)}
      {campo("passeio_duracao_padrao_min", "Duração do passeio padrão (min)")}
      {campo("tarifa_woovi_centavos", "Tarifa Woovi por Pix (R$, paga pela plataforma)", true)}
      {msg && <p className="aviso">{msg}</p>}
      <button className="btn" onClick={salvar}>Salvar taxas</button>
    </div>
  );
}

function Historico() {
  const [lista, setLista] = useState<any[] | null>(null);
  useEffect(() => { supabase.rpc("mod_historico").then(({ data }) => setLista(data ?? [])); }, []);
  if (!lista) return <div className="spinner" />;
  if (!lista.length) return <div className="card vazio"><p>Nenhuma ação ainda.</p></div>;
  return <>{lista.map((h, i) => (
    <div key={i} className="card pequeno"><b>{h.acao.replace(/_/g, " ")}</b> · {h.alvo ?? ""}<br />
      <span className="muted">{dataHora(h.criado_em)} por {h.moderador}{h.detalhe ? ` · ${h.detalhe}` : ""}</span></div>
  ))}</>;
}

function SuporteMod() {
  const [status, setStatus] = useState<string | null>("aberto");
  const [lista, setLista] = useState<any[] | null>(null);
  const [resp, setResp] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  async function carregar() {
    const { data, error } = await supabase.rpc("mod_chamados", { p_status: status });
    if (error) setMsg(erroMsg(error)); else setLista(data ?? []);
  }
  useEffect(() => { setLista(null); carregar(); }, [status]); // eslint-disable-line
  async function responder(id: string, fechar: boolean) {
    const { error } = await supabase.rpc("mod_responder_chamado", { p_id: id, p_resposta: resp[id] ?? "", p_fechar: fechar });
    setMsg(error ? erroMsg(error) : "Resposta enviada ✔ O usuário vê em Ajustes → Ajuda e suporte."); carregar();
  }
  return (
    <>
      <div className="seg">{[["aberto", "Abertos"], ["respondido", "Respondidos"], ["fechado", "Resolvidos"], [null, "Todos"]].map(([k, t]) =>
        <button key={String(k)} className={status === k ? "ativa" : ""} onClick={() => setStatus(k)}>{t}</button>)}</div>
      {msg && <p className="aviso">{msg}</p>}
      {!lista ? <div className="spinner" /> : lista.length === 0 ? <div className="card vazio"><p>Nenhum chamado.</p></div> : lista.map((c) => (
        <div key={c.id} className="card">
          <b>{c.assunto}</b> <span className="badge azul">{c.categoria}</span> <span className="badge">{c.app === "pro" ? "app Pro" : "app cliente"}</span>
          <p className="pequeno muted">{c.nome} · {c.email} · {dataHora(c.criado_em)}</p>
          <p>{c.mensagem}</p>
          {c.dispositivo && <p className="pequeno muted">📱 {c.dispositivo}</p>}
          {c.resposta && <p className="aviso">Resposta: {c.resposta}</p>}
          {c.status !== "fechado" && <>
            <textarea className="input" rows={2} placeholder="Escreva a resposta" value={resp[c.id] ?? ""} onChange={(e) => setResp({ ...resp, [c.id]: e.target.value })} />
            <div className="mod-acoes">
              <button className="btn pequeno" disabled={!resp[c.id]} onClick={() => responder(c.id, false)}>Responder</button>
              <button className="btn sec pequeno" onClick={() => responder(c.id, true)}>Responder e encerrar</button>
            </div>
          </>}
        </div>
      ))}
    </>
  );
}

function Erros() {
  const [lista, setLista] = useState<any[] | null>(null);
  const [aberto, setAberto] = useState<number | null>(null);
  useEffect(() => { supabase.rpc("mod_erros").then(({ data }) => setLista(data ?? [])); }, []);
  if (!lista) return <div className="spinner" />;
  if (!lista.length) return <div className="card vazio"><div className="ic">✅</div><p>Nenhum erro nos últimos 30 dias.</p></div>;
  return (
    <>
      <p className="muted pequeno">Erros capturados sozinhos nos celulares dos usuários (últimos 30 dias), agrupados pela mensagem.</p>
      {lista.map((e, i) => (
        <div key={i} className="card pequeno clicavel" onClick={() => setAberto(aberto === i ? null : i)}>
          <b>🐞 {e.mensagem}</b>
          <p className="muted">{e.app === "pro" ? "app Pro" : "app cliente"} · {e.vezes}x · {e.usuarios} usuário(s) · último {dataHora(e.ultimo)}</p>
          {aberto === i && <>
            <p className="muted">Tela: {e.exemplo_url}<br />📱 {e.navegador}</p>
            <pre className="mod-pilha">{e.exemplo_pilha}</pre>
          </>}
        </div>
      ))}
    </>
  );
}

const TIPOS_SEG: Record<string, string> = { limite_excedido: "Muitas ações seguidas (possível robô/spam)", codigo_retirada_errado: "Código de retirada errado" };
function Seguranca() {
  const [lista, setLista] = useState<any[] | null>(null);
  useEffect(() => { supabase.rpc("mod_seguranca").then(({ data }) => setLista(data ?? [])); }, []);
  return (
    <>
      <div className="card pequeno">
        <b>🔒 Proteções ativas</b>
        <ul className="mod-lista">
          <li>Cada usuário só vê e altera os próprios dados (regras de acesso em todas as tabelas).</li>
          <li>Visitante sem login não acessa nenhum dado.</li>
          <li>Endereço e telefone só são liberados depois do Pix confirmado.</li>
          <li>Documentos e fotos dos passeios em pastas privadas.</li>
          <li>Pagamento confirmado direto na Woovi (não dá para falsificar).</li>
          <li>Limite de ações por minuto contra robôs e spam.</li>
          <li>Código de retirada bloqueia após 5 tentativas erradas.</li>
          <li>Chaves secretas só no servidor, nunca no app ou no GitHub.</li>
          <li>Site com HTTPS obrigatório e proteção contra páginas falsas e scripts de fora.</li>
          <li>Backup automático diário.</li>
        </ul>
      </div>
      <div className="secao">Alertas</div>
      {!lista ? <div className="spinner" /> : lista.length === 0 ? <div className="card vazio"><div className="ic">🛡️</div><p>Nenhum alerta.</p></div> : lista.map((s, i) => (
        <div key={i} className="card pequeno"><b>⚠️ {TIPOS_SEG[s.tipo] ?? s.tipo}</b><br />
          <span className="muted">{dataHora(s.criado_em)} · {s.nome ?? "—"} · {s.detalhe}</span></div>
      ))}
    </>
  );
}

function Backup() {
  const [lista, setLista] = useState<any[] | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  async function carregar() { const { data } = await supabase.rpc("mod_backups"); setLista(data ?? []); }
  useEffect(() => { carregar(); }, []);
  async function chamar(corpo: any) {
    const { data, error } = await supabase.functions.invoke("backup", { body: corpo });
    let m = data?.error ?? error?.message;
    try { m = (await (error as any)?.context?.json())?.error ?? m; } catch { /* ignore */ }
    if (m) throw new Error(m);
    return data;
  }
  async function criar() {
    setOcupado(true); setMsg(null);
    try { const d = await chamar({ acao: "criar" }); setMsg(`Backup feito ✔ ${d.clientes} clientes e ${d.profissionais} profissionais.`); carregar(); }
    catch (e) { setMsg((e as Error).message); } finally { setOcupado(false); }
  }
  async function baixar(pasta: string, arquivo: string) {
    try { const d = await chamar({ acao: "baixar", caminho: `${pasta}/${arquivo}` }); window.open(d.url, "_blank"); }
    catch (e) { setMsg((e as Error).message); }
  }
  return (
    <>
      <div className="card pequeno">
        <b>💾 Backup automático todo dia às 3h</b>
        <p className="muted">Guarda clientes, profissionais, pets, atendimentos, pagamentos e avaliações em pasta privada. Cada backup fica 30 dias. Os arquivos .csv abrem no Excel.</p>
        <button className="btn" disabled={ocupado} onClick={criar}>{ocupado ? "Fazendo backup..." : "Fazer backup agora"}</button>
      </div>
      {msg && <p className="aviso">{msg}</p>}
      {!lista ? <div className="spinner" /> : lista.map((b) => (
        <div key={b.id} className="card pequeno">
          <b>{dataHora(b.criado_em)}</b> <span className="badge">{b.origem === "automatico" ? "automático" : "manual"}</span>
          <p className="muted">{b.clientes} clientes · {b.profissionais} profissionais · {b.pets} pets · {b.agendamentos} atendimentos · {b.tamanho_kb} KB</p>
          <div className="mod-acoes">
            <button className="btn sec pequeno" onClick={() => baixar(b.pasta, "clientes.csv")}>👤 Clientes (Excel)</button>
            <button className="btn sec pequeno" onClick={() => baixar(b.pasta, "profissionais.csv")}>🐾 Dog walkers (Excel)</button>
            <button className="btn sec pequeno" onClick={() => baixar(b.pasta, "completo.json")}>📦 Completo</button>
          </div>
        </div>
      ))}
      <p className="muted pequeno">⚠️ Os arquivos têm dados pessoais (LGPD). Guarde em local seguro e não compartilhe.</p>
    </>
  );
}
