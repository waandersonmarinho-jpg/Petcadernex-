// Configurações do profissional: tudo editável, do perfil à exclusão da conta.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase, useAuth, DadosPessoais, reais, TIPOS_SERVICO, CATEGORIAS, erroMsg, useTaxas, calcularValores, MinhasAvaliacoes,
  Secao, NotificacoesConfig, ContaSeguranca, ExcluirConta, VerificacaoIdentidade, TemaSeletor, RegrasPro, BaixarApp, useEhModerador, SuporteUsuario } from "@petcadernex/shared";

export default function Perfil() {
  const { perfil, session } = useAuth();
  const moderador = useEhModerador();
  const [c, setC] = useState<any>(null);
  const [servicos, setServicos] = useState<any[]>([]);
  const taxas = useTaxas();
  const [novo, setNovo] = useState({ tipo: "passeio", preco: "35,00", duracao_min: "40", adicional: "", descricao: "" });
  // padrão do passeio vem da tabela de taxas
  useEffect(() => {
    setNovo((n) => n.tipo !== "passeio" ? n : {
      ...n,
      preco: (taxas.passeio_preco_padrao_centavos / 100).toFixed(2).replace(".", ","),
      duracao_min: String(taxas.passeio_duracao_padrao_min),
    });
  }, [taxas]);
  const [msg, setMsg] = useState<string | null>(null);

  async function carregar() {
    if (!perfil) return;
    const [{ data: cad }, { data: s }] = await Promise.all([
      supabase.from("cuidadoras").select("*").eq("profile_id", perfil.id).single(),
      supabase.from("servicos").select("*").eq("cuidadora_id", perfil.id).order("tipo"),
    ]);
    setC(cad); setServicos(s ?? []);
  }
  useEffect(() => { carregar(); }, [perfil]); // eslint-disable-line react-hooks/exhaustive-deps

  async function salvarProf() {
    const cnpj = (c.cnpj ?? "").replace(/\D/g, "");
    if (cnpj && cnpj.length !== 14) return setMsg("CNPJ deve ter 14 números (ou deixe em branco).");
    const chave = c.tipo_chave_pix === "cpf" || c.tipo_chave_pix === "cnpj" ? (c.chave_pix ?? "").replace(/\D/g, "") : (c.chave_pix ?? "").trim();
    if (c.tipo_chave_pix === "cpf" && chave.length !== 11) return setMsg("A chave Pix CPF deve ter 11 números.");
    const { error } = await supabase.from("cuidadoras").update({
      bio: c.bio, experiencia_anos: Number(c.experiencia_anos) || 0, raio_km: Number(c.raio_km) || 5,
      max_caes_dia: Number(c.max_caes_dia) || 1, categorias: c.categorias?.length ? c.categorias : ["pet_sitter"],
      tipo_chave_pix: c.tipo_chave_pix || "cpf", chave_pix: chave || null,
      cnpj: cnpj || null, razao_social: c.razao_social || null,
    }).eq("profile_id", perfil!.id);
    if (error) return setMsg(erroMsg(error));
    if (!chave) return setMsg("Perfil salvo ✔ Cadastre sua chave Pix (CPF) para receber.");
    // cria/confere a subconta Woovi com a chave Pix
    const { data: r, error: e2 } = await supabase.functions.invoke("woovi-subconta");
    let m2 = r?.error ?? e2?.message;
    try { m2 = (await (e2 as any)?.context?.json())?.error ?? m2; } catch { /* ignore */ }
    setMsg(r?.ok ? "Perfil salvo ✔ Chave Pix confirmada: seus repasses vão direto para ela." : `Perfil salvo, mas a chave Pix não foi confirmada: ${m2}`);
    carregar();
  }

  const centavos = (v: string) => Math.round(Number(v.replace(",", ".")) * 100) || 0;

  async function addServico() {
    if (!centavos(novo.preco)) return setMsg("Informe o preço.");
    if (centavos(novo.preco) < taxas.preco_minimo_centavos) return setMsg(`O preço mínimo é ${reais(taxas.preco_minimo_centavos)}.`);
    const { error } = await supabase.from("servicos").upsert({
      cuidadora_id: perfil!.id, tipo: novo.tipo, preco_centavos: centavos(novo.preco),
      duracao_min: novo.tipo === "hospedagem" ? null : Number(novo.duracao_min) || null,
      adicional_pet_centavos: centavos(novo.adicional), descricao: novo.descricao || null, ativo: true,
    }, { onConflict: "cuidadora_id,tipo" });
    if (error) setMsg(erroMsg(error)); else { setNovo({ ...novo, preco: "", adicional: "", descricao: "" }); carregar(); }
  }

  async function excluirServico(s: any) {
    if (!confirm(`Excluir o serviço "${TIPOS_SERVICO[s.tipo]}"?`)) return;
    const { error } = await supabase.from("servicos").delete().eq("id", s.id);
    if (error) {
      // já tem agendamentos ligados: em vez de apagar, pausa
      await supabase.from("servicos").update({ ativo: false }).eq("id", s.id);
      setMsg("Esse serviço já tem atendimentos no histórico, então foi pausado em vez de excluído.");
    }
    carregar();
  }

  async function pausarPerfil(ativa: boolean) {
    const { error } = await supabase.from("cuidadoras").update({ ativa }).eq("profile_id", perfil!.id);
    if (error) return setMsg(erroMsg(error));
    if (!ativa) await supabase.from("cuidadoras_online").delete().eq("cuidadora_id", perfil!.id);
    carregar();
  }

  async function alternar(s: any) {
    await supabase.from("servicos").update({ ativo: !s.ativo }).eq("id", s.id);
    carregar();
  }

  return (
    <>
      <h1>Configurações</h1>
      <p className="muted pequeno">{session?.user.email} · {c?.verificada ? <span className="badge verde">✔ Verificada</span> : <span className="badge amarelo">Em análise</span>}
        {c && !c.ativa && <> · <span className="badge cinza">Perfil pausado</span></>}</p>
      {msg && <p className="aviso">{msg}</p>}
      {moderador && <Link className="btn" to="/moderacao" style={{ marginBottom: 12 }}>🛡️ Painel de moderação</Link>}

      <Secao icone="/ic/dados.png" titulo="Dados pessoais" sub="Nome, telefone, foto e endereço de base">
        <DadosPessoais textoLocal="Sua base de atendimento (centro do raio onde você atende)" />
      </Secao>

      {c && !c.verificada && (
        <Secao icone="🤳" titulo="Verificação de identidade" sub="Selfie + documento para aparecer na busca" aberta>
          <VerificacaoIdentidade />
        </Secao>
      )}

      {c && (
        <Secao icone="/ic/pata.png" titulo="Perfil profissional e Pix" sub="Como atua, raio, chave Pix e CNPJ">
        <div className="card form">
          <label>Como você atua</label>
          <div style={{ marginBottom: 10 }}>
            {Object.entries(CATEGORIAS).map(([k, v]) => {
              const sel = (c.categorias ?? []).includes(k);
              return <span key={k} className={`chip ${sel ? "sel" : ""}`} onClick={() => setC({ ...c, categorias: sel ? c.categorias.filter((x: string) => x !== k) : [...(c.categorias ?? []), k] })}>{v}</span>;
            })}
            <p className="muted pequeno">Dog walker: cadastre o serviço “Passeio” abaixo para aparecer na busca de passeios.</p>
          </div>
          <label>Sobre você<textarea className="input" value={c.bio ?? ""} onChange={(e) => setC({ ...c, bio: e.target.value })} placeholder="Experiência, cuidados que oferece, se tem quintal..." /></label>
          <div className="grid3">
            <label>Anos de experiência<input className="input" inputMode="numeric" value={c.experiencia_anos ?? 0} onChange={(e) => setC({ ...c, experiencia_anos: e.target.value })} /></label>
            <label>Raio (km)<input className="input" inputMode="decimal" value={c.raio_km} onChange={(e) => setC({ ...c, raio_km: e.target.value })} /></label>
            <label>Cães/dia<input className="input" inputMode="numeric" value={c.max_caes_dia} onChange={(e) => setC({ ...c, max_caes_dia: e.target.value })} /></label>
          </div>
          <div className="caixa-info">
            <b>💸 Onde você recebe</b>
            <p className="muted pequeno">Ao finalizar cada serviço, o valor vai direto por Pix para a sua chave. Use o seu CPF como chave (ele precisa estar cadastrado como chave Pix no seu banco).</p>
            <div className="grid2">
              <label>Tipo da chave<select className="input" value={c.tipo_chave_pix ?? "cpf"} onChange={(e) => setC({ ...c, tipo_chave_pix: e.target.value })}>
                <option value="cpf">CPF (recomendado)</option><option value="cnpj">CNPJ</option><option value="email">E-mail</option>
                <option value="telefone">Telefone</option><option value="aleatoria">Aleatória</option></select></label>
              <label>Chave Pix<input className="input" inputMode={(c.tipo_chave_pix ?? "cpf") === "cpf" ? "numeric" : "text"} value={c.chave_pix ?? ""}
                placeholder={(c.tipo_chave_pix ?? "cpf") === "cpf" ? "000.000.000-00" : ""} onChange={(e) => setC({ ...c, chave_pix: e.target.value })} /></label>
            </div>
            {c.subconta_pix ? <span className="badge verde">✔ Chave confirmada na Woovi</span>
              : c.subconta_erro ? <span className="badge vermelho">Chave não confirmada</span>
              : <span className="badge amarelo">Salve para confirmar a chave</span>}
          </div>
          <div className="grid2">
            <label>CNPJ (opcional, ex.: MEI)<input className="input" inputMode="numeric" value={c.cnpj ?? ""} onChange={(e) => setC({ ...c, cnpj: e.target.value })} placeholder="00.000.000/0001-00" /></label>
            <label>Razão social (opcional)<input className="input" value={c.razao_social ?? ""} onChange={(e) => setC({ ...c, razao_social: e.target.value })} /></label>
          </div>
          <button className="btn" onClick={salvarProf}>Salvar perfil profissional</button>
        </div>
        </Secao>
      )}

      <Secao icone="💲" titulo="Serviços e preços" sub="Criar, editar, pausar ou excluir">
      {servicos.map((s) => (
        <div key={s.id} className="card item">
          <div className="info">
            <b>{TIPOS_SERVICO[s.tipo]} {!s.ativo && <span className="badge cinza">pausado</span>}</b>
            <span className="muted pequeno">{reais(s.preco_centavos)}{s.tipo === "hospedagem" ? "/dia" : ""}{s.duracao_min ? ` · ${s.duracao_min} min` : ""}{s.adicional_pet_centavos ? ` · +${reais(s.adicional_pet_centavos)} por cão extra` : ""}</span>
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            <button className="btn sec pequeno" onClick={() => alternar(s)}>{s.ativo ? "Pausar" : "Ativar"}</button>
            <button className="btn sec pequeno" aria-label="Excluir serviço" onClick={() => excluirServico(s)}>🗑️</button>
          </div>
        </div>
      ))}
      <div className="card form">
        <div className="grid2">
          <label>Serviço<select className="input" value={novo.tipo} onChange={(e) => {
            const tipo = e.target.value;
            setNovo(tipo === "passeio"
              ? { ...novo, tipo, preco: (taxas.passeio_preco_padrao_centavos / 100).toFixed(2).replace(".", ","), duracao_min: String(taxas.passeio_duracao_padrao_min) }
              : { ...novo, tipo, duracao_min: tipo === "hospedagem" ? "" : "60" });
          }}>
            {Object.entries(TIPOS_SERVICO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label>Preço (R$){novo.tipo === "hospedagem" ? " por dia" : ""}<input className="input" inputMode="decimal" value={novo.preco} onChange={(e) => setNovo({ ...novo, preco: e.target.value })} placeholder="50,00" /></label>
          {novo.tipo !== "hospedagem" && <label>Duração (min)<input className="input" inputMode="numeric" value={novo.duracao_min} onChange={(e) => setNovo({ ...novo, duracao_min: e.target.value })} /></label>}
          <label>Por cão extra (R$)<input className="input" inputMode="decimal" value={novo.adicional} onChange={(e) => setNovo({ ...novo, adicional: e.target.value })} placeholder="0,00" /></label>
        </div>
        <label>Descrição<input className="input" value={novo.descricao} onChange={(e) => setNovo({ ...novo, descricao: e.target.value })} placeholder="Ex.: passeio no parque com fotos" /></label>
        <button className="btn sec" onClick={addServico}>Salvar serviço</button>
        {centavos(novo.preco) > 0 && (() => {
          const v = calcularValores(centavos(novo.preco), taxas);
          return <p className="pequeno">Você recebe <b>{reais(v.repasse)}</b> (taxa de {taxas.taxa_profissional_percent}%). O tutor paga {reais(v.total)}.</p>;
        })()}
        <p className="muted pequeno">Preço mínimo: {reais(taxas.preco_minimo_centavos)}. Passeio padrão: {reais(taxas.passeio_preco_padrao_centavos)} por {taxas.passeio_duracao_padrao_min} min. Para editar, escolha o mesmo serviço e salve com o novo preço.</p>
      </div>
      </Secao>

      <Secao icone="🕒" titulo="Horários e folgas" sub="Dias e horas em que você atende">
        <p className="pequeno">Seus horários ficam na Agenda.</p>
        <Link className="btn sec" to="/agenda">Abrir agenda</Link>
      </Secao>

      <Secao icone="/ic/notificacoes.png" titulo="Notificações e latido">
        <NotificacoesConfig app="pro" comLatido />
      </Secao>

      <BaixarApp app="pro" compacto />

      <Secao icone="/ic/aparencia.png" titulo="Aparência" sub="Tema claro, escuro ou automático">
        <TemaSeletor />
      </Secao>

      <Secao icone="/ic/reputacao.png" titulo="Minhas avaliações">
        <MinhasAvaliacoes titulo="O que os clientes dizem de você" />
      </Secao>

      <Secao icone="/ic/ajuda.png" titulo="Ajuda e suporte" sub="Fale com a equipe ou avise de um erro">
        <SuporteUsuario app="pro" />
      </Secao>

      <Secao icone="📜" titulo="Regras e termos de uso">
        <RegrasPro />
      </Secao>

      <Secao icone="/ic/seguranca.png" titulo="Conta e segurança" sub="E-mail, senha e sair">
        <ContaSeguranca />
      </Secao>

      {c && (
        <Secao icone="⏸️" titulo="Pausar perfil" sub={c.ativa ? "Você aparece nas buscas" : "Você não aparece nas buscas"}>
          <div className="online-toggle">
            <div><b>Receber novos pedidos</b><p className="muted pequeno">Pausado, você some da busca e do mapa, mas mantém histórico, avaliações e atendimentos já marcados.</p></div>
            <label className="switch"><input type="checkbox" checked={c.ativa} onChange={(e) => pausarPerfil(e.target.checked)} /><span /></label>
          </div>
        </Secao>
      )}

      <Secao icone="/ic/excluir.png" titulo="Excluir conta" sub="Apaga seus dados de forma definitiva" perigo>
        <ExcluirConta />
      </Secao>
    </>
  );
}
