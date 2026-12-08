import { useEffect, useState } from "react";
import { AuthPage, enderecoOutroApp } from "@petcadernex/shared";
import "./entrada.css";

type Tela = "entrada" | "entrar" | "criar";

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
  { ic: "🔎", t: "Dog walkers perto de você", d: "Encontre profissionais da sua região em poucos toques." },
  { ic: "✅", t: "Profissionais verificados", d: "Identidade conferida por selfie e documento, com avaliações de outros tutores." },
  { ic: "📍", t: "Passeio ao vivo", d: "Acompanhe no mapa por onde seu cão está passeando." },
  { ic: "💳", t: "Pague com Pix", d: "Pagamento rápido e seguro direto pelo app." },
];

const passos = [
  { n: "1", t: "Cadastre seu cão", d: "Nome, porte, cuidados especiais e tudo que o profissional precisa saber." },
  { n: "2", t: "Escolha o dog walker", d: "Veja perfil, avaliações e quem está online agora." },
  { n: "3", t: "Acompanhe e relaxe", d: "Siga o passeio ao vivo e receba o diário do seu cão no final." },
];

/** Página de entrada do app PetCadernex (antes do login). */
export default function Entrada() {
  const [tela, setTela] = useState<Tela>("entrada");

  useEffect(() => { window.scrollTo(0, 0); }, [tela]);

  if (tela !== "entrada") {
    return (
      <div className="entrada-auth">
        <button className="entrada-voltar" onClick={() => setTela("entrada")} aria-label="Voltar para a página inicial">‹</button>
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
          {vantagens.map((v) => (
            <div key={v.t} className="entrada-vantagem">
              <span className="ic">{v.ic}</span>
              <h3>{v.t}</h3>
              <p>{v.d}</p>
            </div>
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
        <div className="rodape-dev">
          <span className="rodape-label">Desenvolvido por</span>
          <strong>Cadernex Labs</strong>
          <span>Tecnologia para o cuidado de pets</span>
        </div>
        <div className="rodape-info">
          <p>📧 <a href="mailto:contato@petcadernex.com.br">contato@petcadernex.com.br</a></p>
          <p>É dog walker ou pet sitter? Acesse <a href={enderecoOutroApp("tutor")}>o app DogWalks</a></p>
        </div>
        <p className="rodape-copy">© {new Date().getFullYear()} PetCadernex · Todos os direitos reservados.</p>
      </footer>
    </div>
  );
}
