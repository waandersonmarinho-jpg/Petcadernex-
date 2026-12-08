// Regras do profissional (resumo dentro do app) + tela de aceite
import { useEffect, useState, type ReactNode } from "react";
import { supabase, erroMsg } from "../supabase";
import { useAuth } from "../auth";

export const VERSAO_REGRAS_PRO = "2026-12";

/** Resumo das regras e termos do profissional, em linguagem simples */
export function RegrasPro() {
  return (
    <div className="regras pequeno">
      <p>Versão {VERSAO_REGRAS_PRO}. Estas regras seguem a lei brasileira e as regras próprias do PetCadernex.</p>
      <h3>1. Quem pode atuar</h3>
      <ul>
        <li>Ter 18 anos ou mais, CPF próprio e passar na verificação por selfie e documento.</li>
        <li>Você trabalha de forma autônoma: não há vínculo de emprego com o PetCadernex. Pode ser MEI (pet sitter e dog walker são permitidos como MEI).</li>
      </ul>
      <h3>2. Bem-estar animal</h3>
      <ul>
        <li>Maus-tratos a cães são crime: pena de 2 a 5 anos de reclusão, multa e proibição da guarda (Lei 9.605/98, art. 32, com a Lei 14.064/2020).</li>
        <li>No máximo 4 cães por passeio, sempre com guia e coleira; focinheira quando a lei da cidade exigir.</li>
        <li>Nada de passeio no asfalto quente ou sol forte; levar água; recolher as fezes.</li>
        <li>Emergência: leve ao veterinário mais próximo e avise o tutor na hora pelo chat.</li>
      </ul>
      <h3>3. Seus deveres no atendimento</h3>
      <ul>
        <li>Pegar o cão só com o código de retirada do tutor; GPS ligado durante todo o passeio; fotos, checklist e diário preenchidos.</li>
        <li>Quem está com o animal responde pelos danos que ele causar (Código Civil, art. 936).</li>
      </ul>
      <h3>4. Preços e recebimento</h3>
      <ul>
        <li>Preço mínimo R$ 35,00. Passeio padrão R$ 35,00 por 40 min.</li>
        <li>A taxa do profissional é 5%. O tutor paga à parte 10% + R$ 2,00.</li>
        <li>Pagamento só pelo app. O valor fica guardado e vai por Pix para a sua chave (CPF ou CNPJ no seu nome) quando você finaliza o atendimento.</li>
        <li>Declarar a renda e emitir nota fiscal, quando exigido, é sua responsabilidade.</li>
      </ul>
      <h3>5. Cancelamentos</h3>
      <ul>
        <li>Recusar pedido pendente: sem problema. Cancelar com menos de 24 h: advertência. Faltar: advertência grave; 2 faltas em 90 dias = suspensão.</li>
        <li>Reclamações: até 7 dias após o atendimento; o repasse fica retido até a decisão (até 10 dias úteis).</li>
      </ul>
      <h3>6. Proibido</h3>
      <ul>
        <li>Maltratar ou abandonar o cão; combinar serviço ou pagamento por fora; desligar o GPS ou falsificar fotos e relatos.</li>
        <li>Usar conta de outra pessoa; discriminar, assediar ou ofender; usar dados do tutor fora do atendimento.</li>
        <li>Trabalhar sob efeito de álcool ou drogas; postar fotos do cão ou da casa sem autorização.</li>
      </ul>
      <h3>7. Avaliações e penalidades</h3>
      <ul>
        <li>Nota abaixo de 3,5 (com 10+ avaliações): suspensão até nova análise. 3 advertências em 90 dias: 15 dias de suspensão.</li>
        <li>Maus-tratos, violência ou fraude: exclusão imediata. Antes de punir, você é avisado e tem 5 dias para se defender (exceto em risco ao animal).</li>
      </ul>
      <h3>8. Seus dados (LGPD)</h3>
      <ul>
        <li>Usamos seus dados só para operar o app, pagar e manter a segurança (Lei 13.709/2018). Você pode ver, corrigir e excluir seus dados.</li>
        <li>Excluir a conta apaga seus dados pessoais; ficam só os registros de pagamento sem nome. Registros de acesso são guardados por 6 meses (Marco Civil da Internet, art. 15).</li>
      </ul>
      <h3>9. Mudanças</h3>
      <ul><li>Avisamos mudanças nas regras com 15 dias de antecedência.</li></ul>
    </div>
  );
}

/** Bloqueia o app Pro até o profissional aceitar a versão atual das regras */
export function AceiteRegrasPro({ children }: { children: ReactNode }) {
  const { perfil, sair } = useAuth();
  const [aceito, setAceito] = useState<boolean | null>(null);
  const [marcado, setMarcado] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!perfil) return;
    supabase.from("termos_aceitos").select("versao").eq("app", "pro").eq("versao", VERSAO_REGRAS_PRO).maybeSingle()
      .then(({ data, error }) => setAceito(error ? true : !!data)); // se a tabela falhar, não trava o app
  }, [perfil]);

  async function aceitar() {
    const { error } = await supabase.rpc("aceitar_termos", { p_app: "pro", p_versao: VERSAO_REGRAS_PRO });
    if (error) return setMsg(erroMsg(error));
    setAceito(true);
  }

  if (aceito === null) return null;
  if (aceito) return <>{children}</>;
  return (
    <div className="pagina-centro" style={{ padding: 16, maxWidth: 640, margin: "0 auto" }}>
      <h1>Regras do profissional</h1>
      <p className="muted pequeno">Leia antes de começar a atender pelo PetCadernex Pro.</p>
      <div className="card" style={{ maxHeight: "60vh", overflowY: "auto" }}><RegrasPro /></div>
      <label className="pequeno" style={{ display: "flex", gap: 8, alignItems: "flex-start", margin: "14px 0" }}>
        <input type="checkbox" checked={marcado} onChange={(e) => setMarcado(e.target.checked)} style={{ width: 20, height: 20, flexShrink: 0 }} />
        Li e aceito as Regras e Termos de Uso do Profissional e a Política de Privacidade.
      </label>
      {msg && <p className="aviso erro">{msg}</p>}
      <button className="btn" disabled={!marcado} onClick={aceitar}>Aceitar e continuar</button>
      <button className="link" onClick={sair}>Sair</button>
    </div>
  );
}
