import { useAuth, DadosPessoais, MinhasAvaliacoes } from "@petcadernex/shared";

export default function Perfil() {
  const { sair, session } = useAuth();
  return (
    <>
      <h1>Meu perfil</h1>
      <p className="muted pequeno">{session?.user.email}</p>
      <DadosPessoais textoLocal="Sua localização (usada para achar cuidadoras perto de você)" />
      <p className="muted pequeno">Seu endereço só é mostrado à cuidadora depois que o pagamento é confirmado.</p>
      <MinhasAvaliacoes titulo="Sua reputação como cliente" />
      <button className="btn perigo" onClick={sair}>Sair</button>
    </>
  );
}
