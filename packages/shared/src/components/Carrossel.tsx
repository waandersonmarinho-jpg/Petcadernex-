// Carrossel de fotos de cães (fotos em public/fotos de cada app)
import { useEffect, useState } from "react";

export const FOTOS_CAES: { src: string; quadrada: string; alt: string; posicao?: string }[] = [
  { src: "/fotos/dogwalker-moca.jpg", quadrada: "/fotos/dogwalker-moca-quadrada.jpg", alt: "Dog walker passeando com quatro cães no parque", posicao: "50% 45%" },
  { src: "/fotos/dogwalker-rapaz.jpg", quadrada: "/fotos/dogwalker-rapaz-quadrada.jpg", alt: "Dog walker passeando com quatro cães no parque", posicao: "50% 40%" },
  { src: "/fotos/cao-schnauzer.jpg", quadrada: "/fotos/cao-schnauzer-quadrada.jpg", alt: "Schnauzer feliz no passeio" },
  { src: "/fotos/cao-boxer.jpg", quadrada: "/fotos/cao-boxer-quadrada.jpg", alt: "Boxer sorrindo no parque" },
  { src: "/fotos/cao-border-collie.jpg", quadrada: "/fotos/cao-border-collie-quadrada.jpg", alt: "Border collie de peitoral no passeio" },
];

export function Carrossel({ altura = 200, legendas, intervaloMs = 4500 }: {
  altura?: number; legendas?: string[]; intervaloMs?: number;
}) {
  const [i, setI] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setI((x) => (x + 1) % FOTOS_CAES.length), intervaloMs);
    return () => clearInterval(t);
  }, [intervaloMs]);

  return (
    <div className="carrossel" style={{ height: altura }}>
      {FOTOS_CAES.map((f, k) => (
        <img key={f.src} src={f.src} alt={f.alt} className={k === i ? "ativa" : ""} loading={k === 0 ? "eager" : "lazy"}
          style={f.posicao ? { objectPosition: f.posicao } : undefined} />
      ))}
      {legendas?.[i] && <div className="carrossel-legenda">{legendas[i]}</div>}
      <div className="carrossel-pontos">
        {FOTOS_CAES.map((f, k) => (
          <button key={f.src} className={k === i ? "ativo" : ""} onClick={() => setI(k)} aria-label={`Foto ${k + 1}`} />
        ))}
      </div>
    </div>
  );
}
