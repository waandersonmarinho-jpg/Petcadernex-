// Configurações do tutor
import { useAuth, DadosPessoais, MinhasAvaliacoes, Secao, NotificacoesConfig, ContaSeguranca, ExcluirConta, TemaSeletor } from "@petcadernex/shared";

export default function Perfil() {
  const { session } = useAuth();
  return (
    <>
      <h1>Configurações</h1>
      <p className="muted pequeno">{session?.user.email}</p>
      <Secao icone="👤" titulo="Dados pessoais" sub="Nome, telefone, foto e endereço">
        <DadosPessoais textoLocal="Sua localização (usada para achar cuidadoras perto de você)" />
        <p className="muted pequeno">Seu endereço só é mostrado ao profissional depois que o pagamento é confirmado.</p>
      </Secao>
      <Secao icone="🔔" titulo="Notificações"><NotificacoesConfig app="tutor" /></Secao>
      <Secao icone="🎨" titulo="Aparência" sub="Tema claro, escuro ou automático"><TemaSeletor /></Secao>
      <Secao icone="⭐" titulo="Minha reputação"><MinhasAvaliacoes titulo="Sua reputação como cliente" /></Secao>
      <Secao icone="🔐" titulo="Conta e segurança" sub="E-mail, senha e sair"><ContaSeguranca /></Secao>
      <Secao icone="🗑️" titulo="Excluir conta" sub="Apaga seus dados de forma definitiva" perigo><ExcluirConta /></Secao>
    </>
  );
}
