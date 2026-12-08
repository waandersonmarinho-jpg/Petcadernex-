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
  { ic: "📍", t: "Pedidos da sua região", d: "Tutores perto de você chamam direto pelo app." },
  { ic: "🐕", t: "Passeios em grupo", d: "Atenda vários cães no mesmo passeio e ganhe mais." },
  { ic: "🛰️", t: "GPS profissional", d: "O tutor acompanha o passeio ao vivo e confia no seu trabalho." },
  { ic: "💸", t: "Receba por Pix", d: "Finalizou o passeio, o pagamento vai para a sua chave Pix." },
];

const passos = [
  { n: "1", t: "Crie sua conta", d: "Cadastro rápido com e-mail e senha." },
  { n: "2", t: "Verifique sua identidade", d: "Selfie e documento para ganhar o selo de profissional verificado." },
  { n: "3", t: "Fique online", d: "Ative o botão Ficar online e comece a receber pedidos." },
];

/** Página de entrada do app DogWalks (antes do login). */
export default function Entrada() {
  const [tela, setTela] = useState<Tela>("entrada");

  useEffect(() => { window.scrollTo(0, 0); }, [tela]);

  if (tela !== "entrada") {
    return (
      <div className="entrada-auth">
        <button className="entrada-voltar" onClick={() => setTela("entrada")} aria-label="Voltar para a página inicial">‹</button>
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
        <div className="rodape-dev">
          <span className="rodape-label">Desenvolvido por</span>
          <strong>Cadernex Labs</strong>
          <span>Tecnologia para o cuidado de pets</span>
        </div>
        <div className="rodape-info">
          <p>📧 <a href="mailto:contato@petcadernex.com.br">contato@petcadernex.com.br</a></p>
          <p>É tutor de cão? Acesse <a href={enderecoOutroApp("pro")}>o app PetCadernex</a></p>
        </div>
        <p className="rodape-copy">© {new Date().getFullYear()} DogWalks · PetCadernex · Todos os direitos reservados.</p>
      </footer>
    </div>
  );
}
