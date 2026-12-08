// Alerta sonoro de latido ("au-au") + vibração.
// Navegadores só liberam som depois do primeiro toque na tela; por isso o áudio
// é "destravado" no primeiro toque e o app mostra o botão "Testar latido".
let audio: HTMLAudioElement | null = null;
let destravado = false;
let repetidor: ReturnType<typeof setInterval> | null = null;

function obterAudio() {
  if (!audio) {
    audio = new Audio("/sons/latido.mp3");
    audio.preload = "auto";
  }
  return audio;
}

/** Chame uma vez ao abrir o app: destrava o som no primeiro toque do usuário */
export function prepararSom() {
  if (typeof window === "undefined") return;
  const destravar = () => {
    if (destravado) return;
    const a = obterAudio();
    a.muted = true;
    a.play().then(() => { a.pause(); a.currentTime = 0; a.muted = false; destravado = true; })
      .catch(() => { a.muted = false; });
  };
  window.addEventListener("pointerdown", destravar, { once: false, passive: true });
}

export function somAtivo() {
  try { return localStorage.getItem("pc-som") !== "0"; } catch { return true; }
}
export function definirSom(ligado: boolean) {
  try { localStorage.setItem("pc-som", ligado ? "1" : "0"); } catch { /* ignore */ }
}

/** Um latido + vibração */
export function latir() {
  if ("vibrate" in navigator) navigator.vibrate([180, 90, 220]);
  if (!somAtivo()) return;
  const a = obterAudio();
  a.currentTime = 0;
  a.play().catch(() => { /* som bloqueado até o primeiro toque */ });
}

/** Late agora e repete a cada `intervaloMs` até pararAlerta() (máx. `vezes`) */
export function alertaRepetido(vezes = 6, intervaloMs = 4000) {
  pararAlerta();
  let n = 1;
  latir();
  repetidor = setInterval(() => {
    if (++n > vezes || document.visibilityState === "hidden") { pararAlerta(); return; }
    latir();
  }, intervaloMs);
}

export function pararAlerta() {
  if (repetidor) { clearInterval(repetidor); repetidor = null; }
}
