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
  { ic: "/icones/buscar.png", t: "Dog walkers perto de você", d: "Encontre profissionais da sua região em poucos toques." },
  { ic: "/icones/verificado.png", t: "Profissionais verificados", d: "Identidade conferida por selfie e documento, com avaliações de outros tutores." },
  { ic: "/icones/aovivo.png", t: "Passeio ao vivo", d: "Acompanhe no mapa por onde seu cão está passeando." },
  { ic: "/icones/pix.png", t: "Pague com Pix", d: "Pagamento rápido e seguro direto pelo app." },
];

type Historia = { titulo: string; frase: string; sobre: string[]; comoFunciona: string[]; cta: string };
const historias: Historia[] = [
  {
    titulo: "Dog walkers perto de você",
    frase: "Profissionais qualificados na sua região, com disponibilidade em tempo real.",
    sobre: [
      "O PetCadernex localiza dog walkers e pet sitters que atendem no seu endereço, com base no raio de atendimento definido por cada profissional.",
      "A busca considera o tipo de serviço, a data desejada e a disponibilidade da agenda. Os resultados mostram preço, avaliações e distância aproximada.",
    ],
    comoFunciona: [
      "Buscamos dog walkers e pet sitters dentro do raio de atendimento de cada um.",
      "Você filtra por tipo de serviço, data e categoria (dog walker ou pet sitter).",
      "No mapa \"Online agora\" aparecem os profissionais disponíveis neste momento, com posição aproximada para proteger a segurança deles.",
      "Cada perfil mostra preço, avaliações, serviços e a área onde atende.",
    ],
    cta: "Encontrar um dog walker",
  },
  {
    titulo: "Profissionais verificados",
    frase: "Identidade confirmada e conduta acompanhada em todos os atendimentos.",
    sobre: [
      "Todos os profissionais passam por verificação de identidade antes de aparecer nas buscas. A análise é feita pela equipe do PetCadernex.",
      "A conta só é liberada após a conferência da selfie com o documento oficial e o aceite das regras de conduta e bem-estar animal.",
    ],
    comoFunciona: [
      "Todo profissional envia uma selfie tirada na hora e a foto do RG ou da CNH. Nossa equipe compara o rosto e o nome antes de liberar o perfil.",
      "Depois de cada passeio, você avalia o profissional. Notas baixas levam a advertência, suspensão ou exclusão.",
      "O cão só sai de casa com o código de retirada, que fica no seu celular.",
      "Os profissionais aceitam regras de bem-estar animal baseadas na lei: maus-tratos são crime e levam à exclusão imediata.",
    ],
    cta: "Criar minha conta",
  },
  {
    titulo: "Passeio ao vivo",
    frase: "Localização em tempo real e relatório completo de cada passeio.",
    sobre: [
      "Durante o atendimento, a localização do profissional é enviada em tempo real e exibida no mapa do aplicativo.",
      "Ao final, o tutor recebe o relatório completo do passeio, com trajeto, tempo, distância, fotos e checklist de cuidados.",
    ],
    comoFunciona: [
      "O GPS do profissional manda a posição durante todo o passeio. Você vê tudo no mapa por satélite, com o nome das ruas.",
      "A rota fica desenhada, com distância, velocidade e um gráfico do trajeto.",
      "Você recebe fotos, o checklist (água, xixi, cocô) e um relato no final.",
      "Avisos chegam no celular quando o passeio começa e quando termina.",
    ],
    cta: "Criar minha conta",
  },
  {
    titulo: "Pague com Pix",
    frase: "Pagamento instantâneo, valores transparentes e proteção até a conclusão do serviço.",
    sobre: [
      "O pagamento é feito por Pix, com processamento pela Woovi, instituição regulada pelo Banco Central.",
      "O valor fica retido pela plataforma e só é repassado ao profissional após a conclusão do atendimento, o que protege o tutor em caso de cancelamento.",
    ],
    comoFunciona: [
      "Você paga por Pix (QR Code ou copia e cola), processado pela Woovi.",
      "O valor fica retido até o fim do atendimento. Se o profissional cancelar, o dinheiro volta para você.",
      "O total mostra o preço do serviço, a taxa de 10% e a taxa do app de R$ 2,00.",
      "Comprovante em PDF disponível no app depois do pagamento.",
    ],
    cta: "Criar minha conta",
  },
];

const passos = [
  { n: "1", t: "Cadastre seu cão", d: "Nome, porte, cuidados especiais e tudo que o profissional precisa saber." },
  { n: "2", t: "Escolha o dog walker", d: "Veja perfil, avaliações e quem está online agora." },
  { n: "3", t: "Acompanhe e relaxe", d: "Siga o passeio ao vivo e receba o diário do seu cão no final." },
];

/** Página de entrada do app PetCadernex (antes do login). */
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
          <h2>Sobre o recurso</h2>
          {h.sobre.map((par, k) => <p key={k}>{par}</p>)}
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
        <AuthPage key={tela} tipo="tutor" titulo="PetCadernex" modoInicial={tela}
          subtitulo="Cuidadoras de confiança para o seu cão" />
      </div>
    );
  }

  return (
    <div className="entrada">
      <header className="entrada-hero" style={{ backgroundImage: "url(/fotos/entrada-sofa.jpg)", backgroundPosition: "58% center" }}>
        <div className="entrada-topo">
          <div className="entrada-marca">
            <img src="/icon-192.png" alt="" width={36} height={36} />
            <span>PetCadernex</span>
          </div>
          <button className="entrada-login" onClick={() => setTela("entrar")} aria-label="Entrar">
            <IconeLogin />
            <span>Entrar</span>
          </button>
        </div>

        <div className="entrada-hero-texto">
          <span className="entrada-selo">🐾 Para tutores de cães</span>
          <h1>Seu cão bem cuidado, mesmo quando você não pode</h1>
          <p>Encontre dog walkers verificados perto de você, acompanhe o passeio ao vivo e pague com Pix.</p>
          <div className="entrada-botoes">
            <button className="entrada-cta" onClick={() => setTela("criar")}>Encontrar um dog walker</button>
            <button className="entrada-cta sec" onClick={() => setTela("entrar")}>Já tenho conta</button>
          </div>
        </div>
      </header>

      <section className="entrada-secao">
        <h2>Por que usar o PetCadernex</h2>
        <div className="entrada-grade">
          {vantagens.map((v, i) => (
            <button key={v.t} className="entrada-vantagem" onClick={() => setTela(`h${i}` as Tela)}>
              <img className="ic" src={v.ic} alt="" width={64} height={64} loading="lazy" />
              <h3>{v.t}</h3>
              <p>{v.d}</p>
              <span className="entrada-saiba">Saiba mais ›</span>
            </button>
          ))}
        </div>
      </section>

      <section className="entrada-faixa">
        <img src="/fotos/entrada-entrega.jpg" alt="Tutora recebendo o cão de volta do dog walker" loading="lazy"
          style={{ objectPosition: "55% center" }} />
        <div className="entrada-faixa-texto">
          <h2>Ele volta feliz. Você fica tranquilo.</h2>
          <p>Saiba a hora que o passeio começou, por onde foi e quando terminou.</p>
        </div>
      </section>

      <section className="entrada-secao">
        <h2>Como funciona</h2>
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

      <section className="entrada-final" style={{ backgroundImage: "url(/fotos/entrada-cao.jpg)" }}>
        <div className="entrada-final-texto">
          <h2>Seu melhor amigo merece o melhor passeio</h2>
          <p>Crie sua conta grátis e agende hoje.</p>
          <button className="entrada-cta" onClick={() => setTela("criar")}>Criar minha conta</button>
        </div>
      </section>

      <footer className="entrada-rodape">
        <p><a href="/sobre.html">Sobre o PetCadernex</a> · Perguntas frequentes</p>
        <p>Desenvolvido por <strong>Cadernex Labs</strong></p>
      </footer>
    </div>
  );
}
