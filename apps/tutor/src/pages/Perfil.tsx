// Configurações do tutor
import { useAuth, DadosPessoais, MinhasAvaliacoes, Secao, NotificacoesConfig, ContaSeguranca, ExcluirConta, TemaSeletor, BaixarApp, useEhModerador, SuporteUsuario } from "@petcadernex/shared";
import { Link } from "react-router-dom";

export default function Perfil() {
  const { session } = useAuth();
  const moderador = useEhModerador();
  return (
    <>
      <h1>Configurações</h1>
      <p className="muted pequeno">{session?.user.email}</p>
      {moderador && <Link className="btn" to="/moderacao" style={{ marginBottom: 12 }}>🛡️ Painel de moderação</Link>}
      <Secao icone="/ic/dados.png" titulo="Dados pessoais" sub="Nome, telefone, foto e endereço">
        <DadosPessoais textoLocal="Sua localização (usada para achar cuidadoras perto de você)" />
        <p className="muted pequeno">Seu endereço só é mostrado ao profissional depois que o pagamento é confirmado.</p>
      </Secao>
      <Secao icone="/ic/notificacoes.png" titulo="Notificações"><NotificacoesConfig app="tutor" /></Secao>
      <BaixarApp app="tutor" compacto />
      <Secao icone="/ic/aparencia.png" titulo="Aparência" sub="Tema claro, escuro ou automático"><TemaSeletor /></Secao>
      <Secao icone="/ic/reputacao.png" titulo="Minha reputação"><MinhasAvaliacoes titulo="Sua reputação como cliente" /></Secao>
      <Secao icone="/ic/ajuda.png" titulo="Ajuda e suporte" sub="Fale com a equipe ou avise de um erro"><SuporteUsuario app="tutor" /></Secao>
      <Secao icone="/ic/seguranca.png" titulo="Conta e segurança" sub="E-mail, senha e sair"><ContaSeguranca /></Secao>
      <Secao icone="/ic/excluir.png" titulo="Excluir conta" sub="Apaga seus dados de forma definitiva" perigo><ExcluirConta /></Secao>
    </>
  );
}
