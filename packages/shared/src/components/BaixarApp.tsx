// Botão "Baixar o app": instala o PWA deste endereço (cliente ou profissional).
// Cada área é um app separado, com ícone próprio na tela do celular.
import { useEffect, useState } from "react";

type EventoInstalar = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

// O navegador avisa que dá para instalar logo ao abrir a página: guardamos o aviso aqui
let aviso: EventoInstalar | null = null;
const ouvintes = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); aviso = e as EventoInstalar; ouvintes.forEach((f) => f()); });
  window.addEventListener("appinstalled", () => { aviso = null; ouvintes.forEach((f) => f()); });
}

const instalado = () =>
  typeof window !== "undefined" &&
  (window.matchMedia?.("(display-mode: standalone)").matches || (navigator as any).standalone === true);
const ehIphone = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

/** Endereço do outro app (cliente ↔ profissional) */
export function enderecoOutroApp(app: "tutor" | "pro") {
  const teste = location.hostname.endsWith("vercel.app") || location.hostname === "localhost";
  if (app === "tutor") return teste ? "https://petcadernex-au5b.vercel.app" : "https://pro.petcadernex.com.br";
  return teste ? "https://petcadernex.vercel.app" : "https://www.petcadernex.com.br";
}

export function BaixarApp({ app, compacto }: { app: "tutor" | "pro"; compacto?: boolean }) {
  const [, atualizar] = useState(0);
  const [ajuda, setAjuda] = useState(false);
  useEffect(() => { const f = () => atualizar((n) => n + 1); ouvintes.add(f); return () => { ouvintes.delete(f); }; }, []);

  if (instalado()) return null;
  const nome = app === "pro" ? "PetCadernex Pro" : "PetCadernex";

  async function instalar() {
    if (aviso) {
      await aviso.prompt();
      await aviso.userChoice.catch(() => null);
      aviso = null; atualizar((n) => n + 1);
    } else setAjuda(true);
  }

  return (
    <div className={`baixar-app ${compacto ? "compacto" : ""}`}>
      <button type="button" className="btn-baixar" onClick={instalar}>
        <span className="baixar-ic">⬇️</span>
        <span><b>Baixar o app {nome}</b><small>{app === "pro" ? "Para pet sitters e dog walkers" : "Para tutores de cães"} · grátis</small></span>
      </button>
      {ajuda && (
        <div className="baixar-ajuda">
          {ehIphone() ? (
            <ol>
              <li>Abra este endereço no <b>Safari</b>.</li>
              <li>Toque em <b>Compartilhar</b> (quadrado com seta ↑).</li>
              <li>Toque em <b>Adicionar à Tela de Início</b> → <b>Adicionar</b>.</li>
            </ol>
          ) : (
            <ol>
              <li>Toque nos <b>3 pontinhos ⋮</b> do navegador.</li>
              <li>Toque em <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</li>
              <li>Confirme. O ícone aparece na tela do celular.</li>
            </ol>
          )}
          <button type="button" className="link" onClick={() => setAjuda(false)}>Fechar</button>
        </div>
      )}
    </div>
  );
}

/** Link para a área do outro tipo de usuário */
export function LinkOutroApp({ app }: { app: "tutor" | "pro" }) {
  return (
    <a className="link-outro-app" href={enderecoOutroApp(app)}>
      {app === "tutor" ? "🐾 É pet sitter ou dog walker? Baixe o app PetCadernex Pro" : "🐶 É tutor de cão? Baixe o app PetCadernex"}
    </a>
  );
}
