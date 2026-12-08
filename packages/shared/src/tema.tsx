// Tema claro / escuro / automático (segue o celular)
import { useEffect, useState } from "react";

export type Tema = "claro" | "escuro" | "auto";
const CHAVE = "pc-tema";

export function temaSalvo(): Tema {
  try { return (localStorage.getItem(CHAVE) as Tema) || "auto"; } catch { return "auto"; }
}

function resolver(t: Tema): "claro" | "escuro" {
  if (t !== "auto") return t;
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "escuro" : "claro";
}

/** Aplica o tema na página (chamar antes de desenhar o app) */
export function aplicarTema(t: Tema = temaSalvo()) {
  const r = resolver(t);
  document.documentElement.dataset.tema = r;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", r === "escuro" ? "#0F2747" : "#1E5BB8");
}

/** Acompanha a troca de tema do celular quando estiver em "automático" */
export function iniciarTema() {
  aplicarTema();
  window.matchMedia?.("(prefers-color-scheme: dark)").addEventListener?.("change", () => {
    if (temaSalvo() === "auto") aplicarTema("auto");
  });
}

export function TemaSeletor() {
  const [tema, setTema] = useState<Tema>(temaSalvo());
  useEffect(() => {
    try { localStorage.setItem(CHAVE, tema); } catch { /* ignore */ }
    aplicarTema(tema);
  }, [tema]);
  const op: [Tema, string, string][] = [["claro", "☀️", "Claro"], ["escuro", "🌙", "Escuro"], ["auto", "📱", "Automático"]];
  return (
    <div className="tema-opcoes" role="radiogroup" aria-label="Tema do app">
      {op.map(([k, ic, nome]) => (
        <button key={k} role="radio" aria-checked={tema === k} className={tema === k ? "ativa" : ""} onClick={() => setTema(k)}>
          <span>{ic}</span>{nome}
        </button>
      ))}
    </div>
  );
}
