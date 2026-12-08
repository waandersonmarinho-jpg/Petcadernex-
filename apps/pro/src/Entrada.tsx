import { useEffect, useState } from "react";
import { AuthPage } from "@petcadernex/shared";
import "./entrada.css";

type Tela = "entrada" | "entrar" | "criar" | "h0" | "h1" | "h2" | "h3";

function IconeLogin() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" />
    </svg>
  );
}

const vantagens = [
  { ic: "/icones/pedidos.png", t: "Pedidos da sua região", d: "Tutores perto de você chamam direto pelo app." },
  { ic: "/icones/grupo.png", t: "Passeios em grupo", d: "Atenda vários cães no mesmo passeio e ganhe mais." },
  { ic: "/icones/gps.png", t: "GPS profissional", d: "O tutor acompanha o passeio ao vivo e confia no seu trabalho." },
  { ic: "/icones/receba.png", t: "Receba por Pix", d: "Finalizou o passeio, o pagamento vai para a sua chave Pix." },
];

type Historia = { titulo: string; frase: string; historia: string[]; comoFunciona: string[]; cta: string };
const historias: Historia[] = [
  {
    titulo: "Pedidos da sua região",
    frase: "Os clientes estão perto. O app avisa você.",
    historia: [
      "A Bianca estuda à tarde e tinha as manhãs livres. Gostava de cães, mas não sabia como encontrar clientes sem gastar com anúncio.",
      "Ela criou a conta no DogWalks, definiu um raio de 3 km a partir de casa e tocou em \"Ficar online\". Em menos de uma hora, o celular latiu: um tutor do prédio vizinho queria um passeio para o Max.",
      "Hoje ela tem clientes fixos no próprio bairro e não perde tempo no trânsito entre um passeio e outro.",
    ],
    comoFunciona: [
      "Você escolhe a sua base e o raio de atendimento. Só recebe pedidos de quem está dentro dele.",
      "Quando você está online, aparece no mapa dos tutores da região, em posição aproximada para a sua segurança.",
      "Cada pedido chega com notificação e um alerta de latido, mesmo com o app fechado.",
      "Você vê a nota do tutor antes de aceitar e decide se quer o atendimento.",
    ],
    cta: "Quero receber pedidos",
  },
  {
    titulo: "Passeios em grupo",
    frase: "Mais cães no mesmo passeio, mais renda na mesma hora.",
    historia: [
      "O Marcos fazia um passeio por vez e sentia que o dia rendia pouco.",
      "No DogWalks, ele passou a aceitar tutores que pedem passeio para mais de um cão. Numa mesma saída, leva a Pipoca, o Thor e o Bento, todos da mesma casa, em um único atendimento, e ganha um adicional por cada cão a mais.",
      "Com organização e cães que se dão bem, ele aproveita melhor cada hora de trabalho.",
    ],
    comoFunciona: [
      "O tutor pode incluir vários cães no mesmo pedido. Você vê porte, temperamento e cuidados de cada um antes de aceitar.",
      "Para a segurança dos animais, o limite é de 4 cães por passeio.",
      "Você define o preço do serviço (mínimo de R$ 35,00) e um valor adicional por cão extra.",
      "O checklist e o diário são preenchidos para cada cão.",
    ],
    cta: "Quero ganhar mais",
  },
  {
    titulo: "GPS profissional",
    frase: "Quem mostra o trabalho ganha a confiança do tutor.",
    historia: [
      "A Patrícia perdia clientes porque os tutores ficavam inseguros: \"Será que ela passeou mesmo os 40 minutos?\"",
      "Com o DogWalks, ela liga o GPS profissional ao pegar o cão. O tutor acompanha a rota ao vivo, recebe fotos e, no fim, o diário com distância, tempo e observações.",
      "Os tutores passaram a recomendar a Patrícia para os vizinhos. As avaliações de 5 estrelas viraram a melhor propaganda dela.",
    ],
    comoFunciona: [
      "Dois modos de GPS: Padrão (economiza bateria) e Profissional (mais preciso, com gráfico de altitude e velocidade).",
      "A rota funciona mesmo sem internet por alguns minutos: os pontos são guardados e enviados depois.",
      "Seta de direção, bússola e nome da rua ajudam a se orientar.",
      "Fotos, checklist e relato no final mostram ao tutor o cuidado que você teve.",
    ],
    cta: "Quero o GPS profissional",
  },
  {
    titulo: "Receba por Pix",
    frase: "Finalizou o passeio, o dinheiro vai para você.",
    historia: [
      "O Lucas já tinha levado calote de cliente que dizia \"te pago amanhã\".",
      "No DogWalks, o tutor paga por Pix antes do passeio e a plataforma guarda o valor. Quando o Lucas finaliza o atendimento, o repasse vai direto para a chave Pix do CPF dele.",
      "Agora ele trabalha tranquilo: o dinheiro está garantido antes mesmo de sair com o cão.",
    ],
    comoFunciona: [
      "O pagamento é confirmado direto no banco (Woovi) antes do atendimento começar.",
      "A taxa do profissional é de só 5%. As taxas do tutor não saem do seu valor.",
      "O repasse vai para a chave Pix no seu nome (CPF ou CNPJ) assim que você finaliza.",
      "Você vê tudo em Ganhos e baixa o comprovante em PDF de cada recebimento.",
    ],
    cta: "Quero ser dog walker",
  },
];

const passos = [
  { n: "1", t: "Crie sua conta", d: "Cadastro rápido com e-mail e senha." },
  { n: "2", t: "Verifique sua identidade", d: "Selfie e documento para ganhar o selo de profissional verificado." },
  { n: "3", t: "Fique online", d: "Ative o botão Ficar online e comece a receber pedidos." },
];

/** Página de entrada do app DogWalks (antes do login). */
export default function Entrada() {
  const [tela, setTelaInterna] = useState<Tela>(() => (history.state?.tela as Tela) ?? "entrada");

  // cada tela entra no histórico: o botão voltar do celular volta para a página anterior
  function setTela(t: Tela) {
    if (t === tela) return;
    history.pushState({ tela: t }, "");
    setTelaInterna(t);
  }
  useEffect(() => {
    const voltar = (e: PopStateEvent) => setTelaInterna((e.state?.tela as Tela) ?? "entrada");
    window.addEventListener("popstate", voltar);
    return () => window.removeEventListener("popstate", voltar);
  }, []);

  useEffect(() => { window.scrollTo(0, 0); }, [tela]);

  if (tela.startsWith("h")) {
    const i = Number(tela.slice(1));
    const h = historias[i], v = vantagens[i];
    return (
      <div className="historia">
        <header className="historia-topo">
          <button className="historia-voltar" onClick={() => history.back()} aria-label="Voltar">‹</button>
          <button className="entrada-login" onClick={() => setTela("entrar")} aria-label="Entrar"><IconeLogin /><span>Entrar</span></button>
        </header>
        <div className="historia-capa">
          <img src={v.ic} alt="" width={160} height={160} />
          <h1>{h.titulo}</h1>
          <p>{h.frase}</p>
        </div>
        <section className="historia-texto">
          <h2>Uma história real do dia a dia</h2>
          {h.historia.map((par, k) => <p key={k}>{par}</p>)}
        </section>
        <section className="historia-como">
          <h2>Como funciona</h2>
          <ul>{h.comoFunciona.map((c, k) => <li key={k}>{c}</li>)}</ul>
        </section>
        <div className="historia-acoes">
          <button className="entrada-cta" onClick={() => setTela("criar")}>{h.cta}</button>
          <button className="historia-sec" onClick={() => setTela("entrar")}>Já tenho conta</button>
        </div>
        <nav className="historia-outras">
          <h3>Veja também</h3>
          <div className="historia-outras-lista">
            {vantagens.map((o, k) => k !== i && (
              <button key={k} onClick={() => { history.replaceState({ tela: `h${k}` }, ""); setTelaInterna(`h${k}` as Tela); }}>
                <img src={o.ic} alt="" width={44} height={44} loading="lazy" /><span>{o.t}</span>
              </button>
            ))}
          </div>
        </nav>
        <footer className="entrada-rodape"><p>Desenvolvido por <strong>Cadernex Labs</strong></p></footer>
      </div>
    );
  }

  if (tela !== "entrada") {
    return (
      <div className="entrada-auth">
        <button className="entrada-voltar" onClick={() => history.back()} aria-label="Voltar para a página inicial">‹</button>
        <AuthPage key={tela} tipo="cuidadora" titulo="DogWalks" modoInicial={tela}
          subtitulo="Área profissional para pet sitters e dog walkers" />
      </div>
    );
  }

  return (
    <div className="entrada">
      <header className="entrada-hero" style={{ backgroundImage: "url(/fotos/entrada-moca.jpg)" }}>
        <div className="entrada-topo">
          <div className="entrada-marca">
            <img src="/icon-192.png" alt="" width={36} height={36} />
            <span>DogWalks</span>
          </div>
          <button className="entrada-login" onClick={() => setTela("entrar")} aria-label="Entrar">
            <IconeLogin />
            <span>Entrar</span>
          </button>
        </div>

        <div className="entrada-hero-texto">
          <span className="entrada-selo">🐾 Para dog walkers e pet sitters</span>
          <h1>Transforme seu amor por cães em renda</h1>
          <p>Receba pedidos de passeio perto de você, trabalhe no seu horário e receba por Pix.</p>
          <div className="entrada-botoes">
            <button className="entrada-cta" onClick={() => setTela("criar")}>Quero ser dog walker</button>
            <button className="entrada-cta sec" onClick={() => setTela("entrar")}>Já tenho conta</button>
          </div>
        </div>
      </header>

      <section className="entrada-secao">
        <h2>Por que trabalhar com o DogWalks</h2>
        <div className="entrada-grade">
          {vantagens.map((v, i) => (
            <button key={v.t} className="entrada-vantagem" onClick={() => setTela(`h${i}` as Tela)}>
              <img className="ic" src={v.ic} alt="" width={64} height={64} loading="lazy" />
              <h3>{v.t}</h3>
              <p>{v.d}</p>
              <span className="entrada-saiba">Ver história ›</span>
            </button>
          ))}
        </div>
      </section>

      <section className="entrada-faixa">
        <img src="/fotos/entrada-dois-caes.jpg" alt="Dog walker passeando com dois cães no parque" loading="lazy" />
        <div className="entrada-faixa-texto">
          <h2>Seu escritório é o parque</h2>
          <p>Monte sua agenda, escolha os passeios e acompanhe seus ganhos pelo app.</p>
        </div>
      </section>

      <section className="entrada-secao">
        <h2>Como começar</h2>
        <div className="entrada-passos">
          {passos.map((p) => (
            <div key={p.n} className="entrada-passo">
              <span className="num">{p.n}</span>
              <div>
                <h3>{p.t}</h3>
                <p>{p.d}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="entrada-dupla">
        <img src="/fotos/entrada-rapaz.jpg" alt="Dog walker com três cães em uma ponte no parque" loading="lazy" />
        <div>
          <h2>Profissionais verificados, tutores tranquilos</h2>
          <p>Com o selo de verificação e as avaliações dos clientes, os tutores sabem que podem confiar em você.</p>
          <p>Cada passeio fica registrado com rota, tempo e diário do cão.</p>
        </div>
      </section>

      <section className="entrada-final" style={{ backgroundImage: "url(/fotos/entrada-cao.jpg)" }}>
        <div className="entrada-final-texto">
          <h2>Tem um cão esperando por você</h2>
          <p>Crie sua conta grátis e comece hoje.</p>
          <button className="entrada-cta" onClick={() => setTela("criar")}>Criar minha conta</button>
        </div>
      </section>

      <footer className="entrada-rodape">
        <p>Desenvolvido por <strong>Cadernex Labs</strong></p>
      </footer>
    </div>
  );
}
