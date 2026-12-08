// Comprovante em PDF (pagamento do tutor / recebimento do profissional) com a rota do dinheiro
// e marca d'água PetCadernex. Gera o PDF direto no aparelho, sem biblioteca externa.
import { reais } from "./format";

const dataHora = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).replace(",", " às") : "";

/* ---------- PDF mínimo (A4, Helvetica, acentos em WinAnsi) ---------- */
const W_REG = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const W_BOLD = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
const ESPECIAIS: Record<string, number> = { "–": 0x96, "—": 0x97, "•": 0x95, "“": 0x93, "”": 0x94, "‘": 0x91, "’": 0x92, "…": 0x85, "€": 0x80, " ": 0x20, " ": 0x20 };

function winAnsi(s: string): string {
  let r = "";
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (ESPECIAIS[ch] !== undefined) r += String.fromCharCode(ESPECIAIS[ch]);
    else if (c < 256) r += ch;
    else r += "?";
  }
  return r;
}
function largura(s: string, tam: number, negrito = false) {
  const t = negrito ? W_BOLD : W_REG;
  let w = 0;
  for (const ch of s.replace(/[  ]/g, " ")) {
    const c = ch.normalize("NFD").charCodeAt(0);
    w += c >= 32 && c <= 126 ? t[c - 32] : 556;
  }
  return (w * tam) / 1000;
}
const esc = (s: string) => winAnsi(s).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
const n = (v: number) => (Math.round(v * 100) / 100).toString();
function cor(hex: string) {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((x) => n(x / 255)).join(" ");
}

class Pagina {
  ops: string[] = [];
  texto(x: number, y: number, s: string, tam = 10, o: { negrito?: boolean; cor?: string; alinhar?: "esq" | "dir" | "centro" } = {}) {
    let px = x;
    if (o.alinhar === "dir") px = x - largura(s, tam, o.negrito);
    if (o.alinhar === "centro") px = x - largura(s, tam, o.negrito) / 2;
    this.ops.push(`BT ${cor(o.cor ?? "#1F2937")} rg /${o.negrito ? "F2" : "F1"} ${tam} Tf ${n(px)} ${n(y)} Td (${esc(s)}) Tj ET`);
  }
  retangulo(x: number, y: number, w: number, h: number, preenchimento: string, raio = 0) {
    if (!raio) { this.ops.push(`${cor(preenchimento)} rg ${n(x)} ${n(y)} ${n(w)} ${n(h)} re f`); return; }
    const k = raio * 0.5523, r = raio;
    this.ops.push(`${cor(preenchimento)} rg ${n(x + r)} ${n(y)} m ${n(x + w - r)} ${n(y)} l ${n(x + w - r + k)} ${n(y)} ${n(x + w)} ${n(y + r - k)} ${n(x + w)} ${n(y + r)} c ` +
      `${n(x + w)} ${n(y + h - r)} l ${n(x + w)} ${n(y + h - r + k)} ${n(x + w - r + k)} ${n(y + h)} ${n(x + w - r)} ${n(y + h)} c ` +
      `${n(x + r)} ${n(y + h)} l ${n(x + r - k)} ${n(y + h)} ${n(x)} ${n(y + h - r + k)} ${n(x)} ${n(y + h - r)} c ` +
      `${n(x)} ${n(y + r)} l ${n(x)} ${n(y + r - k)} ${n(x + r - k)} ${n(y)} ${n(x + r)} ${n(y)} c f`);
  }
  linha(x1: number, y1: number, x2: number, y2: number, c = "#D6E2F5", esp = 1, tracejado = false) {
    this.ops.push(`${cor(c)} RG ${esp} w ${tracejado ? "[3 3] 0 d" : "[] 0 d"} ${n(x1)} ${n(y1)} m ${n(x2)} ${n(y2)} l S [] 0 d`);
  }
  circulo(cx: number, cy: number, r: number, preenchimento: string) {
    const k = r * 0.5523;
    this.ops.push(`${cor(preenchimento)} rg ${n(cx + r)} ${n(cy)} m ${n(cx + r)} ${n(cy + k)} ${n(cx + k)} ${n(cy + r)} ${n(cx)} ${n(cy + r)} c ` +
      `${n(cx - k)} ${n(cy + r)} ${n(cx - r)} ${n(cy + k)} ${n(cx - r)} ${n(cy)} c ${n(cx - r)} ${n(cy - k)} ${n(cx - k)} ${n(cy - r)} ${n(cx)} ${n(cy - r)} c ` +
      `${n(cx + k)} ${n(cy - r)} ${n(cx + r)} ${n(cy - k)} ${n(cx + r)} ${n(cy)} c f`);
  }
  visto(cx: number, cy: number) { // ✓ branco desenhado
    this.ops.push(`1 1 1 RG 1.8 w 1 J 1 j ${n(cx - 4)} ${n(cy)} m ${n(cx - 1.2)} ${n(cy - 3)} l ${n(cx + 4.2)} ${n(cy + 3.2)} l S 0 J 0 j`);
  }
  marcaDagua(s: string) {
    this.ops.push("q /GS1 gs");
    for (const [x, y] of [[70, 110], [70, 320], [70, 530]]) {
      this.ops.push(`BT ${cor("#1E5BB8")} rg /F2 64 Tf 0.866 0.5 -0.5 0.866 ${x} ${y} Tm (${esc(s)}) Tj ET`);
    }
    this.ops.push("Q");
  }
}

function montarPdf(p: Pagina): Uint8Array {
  const conteudo = p.ops.join("\n");
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> /ExtGState << /GS1 6 0 R >> >> /Contents 7 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
    "<< /Type /ExtGState /ca 0.07 /CA 0.07 >>",
    `<< /Length ${conteudo.length} >>\nstream\n${conteudo}\nendstream`,
  ];
  let out = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
  const pos: number[] = [];
  objs.forEach((o, i) => { pos.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + pos.map((x) => `${String(x).padStart(10, "0")} 00000 n \n`).join("");
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info << /Title (Comprovante PetCadernex) /Producer (PetCadernex) >> >>\nstartxref\n${xref}\n%%EOF`;
  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 255;
  return bytes;
}

/* ---------- Comprovante ---------- */
export type DadosComprovante = {
  visao: "tutor" | "pro";
  pagamentoId: string;
  correlationId?: string | null;
  servico: string;              // ex.: "Passeio (Dog walker)"
  inicio?: string | null;       // data do atendimento
  tutorNome?: string | null;
  profissionalNome?: string | null;
  precoServico: number;         // centavos
  taxaCliente?: number;         // centavos (10%)
  taxaApp?: number;             // centavos (R$ 2)
  taxaProfissional: number;     // centavos (5%)
  total: number;                // pago pelo tutor
  repasse: number;              // vai para o profissional
  pagoEm?: string | null;
  repasseStatus: string;
  repasseEm?: string | null;
  chavePix?: string | null;     // já mascarada (só no comprovante do profissional)
  percentCliente?: number;
  percentProfissional?: number;
};

export function mascararChave(tipo?: string | null, chave?: string | null) {
  if (!chave) return null;
  const d = chave.replace(/\D/g, "");
  if (tipo === "cpf" && d.length === 11) return `CPF ***.${d.slice(3, 6)}.${d.slice(6, 9)}-**`;
  if (tipo === "cnpj" && d.length === 14) return `CNPJ **.${d.slice(2, 5)}.${d.slice(5, 8)}/****-**`;
  return `${chave.slice(0, 3)}***${chave.slice(-2)}`;
}

export function gerarComprovantePdf(d: DadosComprovante): Uint8Array {
  const p = new Pagina();
  const AZUL = "#1E5BB8", ESCURO = "#0F2747", CINZA = "#6B7280", VERDE = "#16A34A", AMARELO = "#D97706";
  const num = d.pagamentoId.replace(/-/g, "").slice(0, 10).toUpperCase();
  const ehTutor = d.visao === "tutor";

  // fundo e cabeçalho
  p.retangulo(0, 0, 595, 842, "#FFFFFF");
  p.retangulo(0, 752, 595, 90, AZUL);
  p.retangulo(0, 748, 595, 4, "#7FB2F0");
  p.texto(40, 800, "PetCadernex", 26, { negrito: true, cor: "#FFFFFF" });
  p.texto(40, 776, ehTutor ? "Comprovante de pagamento" : "Comprovante de recebimento", 13, { cor: "#DCE9FB" });
  p.texto(555, 802, "Nº " + num, 11, { negrito: true, cor: "#FFFFFF", alinhar: "dir" });
  p.texto(555, 784, d.pagoEm ? "Pago em " + dataHora(d.pagoEm) : "", 9.5, { cor: "#DCE9FB", alinhar: "dir" });

  // valor em destaque
  let y = 712;
  p.retangulo(40, y - 22, 515, 52, "#EEF4FD", 10);
  p.texto(56, y + 10, ehTutor ? "Valor pago via Pix" : "Valor que você recebe", 10, { cor: CINZA });
  p.texto(56, y - 10, reais(ehTutor ? d.total : d.repasse), 20, { negrito: true, cor: ESCURO });
  const pago = !!d.pagoEm;
  const st = ehTutor ? (pago ? ["PAGO", VERDE] : ["AGUARDANDO", AMARELO])
    : d.repasseStatus === "transferido" ? ["RECEBIDO", VERDE] : d.repasseStatus === "cancelado" ? ["CANCELADO", CINZA] : ["A RECEBER", AMARELO];
  const lw = largura(st[0], 10, true) + 20;
  p.retangulo(539 - lw, y - 4, lw, 20, st[1], 10);
  p.texto(539 - lw / 2, y + 2, st[0], 10, { negrito: true, cor: "#FFFFFF", alinhar: "centro" });

  // dados
  y = 660;
  const titulo = (t: string) => { p.texto(40, y, t.toUpperCase(), 9.5, { negrito: true, cor: AZUL }); y -= 8; p.linha(40, y, 555, y); y -= 18; };
  const campo = (rot: string, val?: string | null) => { if (!val) return; p.texto(40, y, rot, 10, { cor: CINZA }); p.texto(555, y, val, 10, { negrito: true, alinhar: "dir" }); y -= 18; };
  titulo("Dados do atendimento");
  campo("Serviço", d.servico);
  campo("Data do atendimento", d.inicio ? dataHora(d.inicio) : null);
  campo(ehTutor ? "Pagador (tutor)" : "Cliente (tutor)", d.tutorNome);
  campo("Profissional", d.profissionalNome);
  campo("Forma de pagamento", "Pix");
  campo("ID da transação", d.correlationId ?? null);

  // valores
  y -= 8;
  titulo(ehTutor ? "Composição do valor" : "Cálculo do seu recebimento");
  const valor = (rot: string, v: number, o: { neg?: boolean; forte?: boolean } = {}) => {
    p.texto(40, y, rot, o.forte ? 11 : 10, { negrito: o.forte, cor: o.forte ? ESCURO : "#1F2937" });
    p.texto(555, y, (o.neg ? "– " : "") + reais(v), o.forte ? 11 : 10, { negrito: true, alinhar: "dir", cor: o.neg ? "#B91C1C" : ESCURO });
    y -= 18;
  };
  if (ehTutor) {
    valor("Valor do serviço", d.precoServico);
    if (d.taxaCliente) valor(`Taxa de serviço (${d.percentCliente ?? 10}%)`, d.taxaCliente);
    if (d.taxaApp) valor("Taxa do app", d.taxaApp);
    p.linha(40, y + 10, 555, y + 10, "#9CA3AF", 0.6, true); y -= 4;
    valor("Total pago", d.total, { forte: true });
  } else {
    valor("Valor do serviço", d.precoServico);
    valor(`Taxa PetCadernex (${d.percentProfissional ?? 5}%)`, d.taxaProfissional, { neg: true });
    p.linha(40, y + 10, 555, y + 10, "#9CA3AF", 0.6, true); y -= 4;
    valor("Você recebe", d.repasse, { forte: true });
    p.texto(40, y, "As taxas pagas pelo tutor não são descontadas do seu valor.", 8.5, { cor: CINZA }); y -= 14;
  }

  // rota do dinheiro
  y -= 10;
  titulo("Rota do dinheiro");
  const liberado = !["retido", "cancelado"].includes(d.repasseStatus);
  const enviado = d.repasseStatus === "transferido";
  const etapas: { feito: boolean; t: string; s: string; v?: string }[] = [
    { feito: pago, t: "1. Tutor pagou via Pix", s: pago ? `${d.tutorNome ?? "Tutor"} · ${dataHora(d.pagoEm)}` : "Aguardando pagamento", v: reais(d.total) },
    { feito: pago, t: "2. PetCadernex recebeu e guardou o valor", s: "Conta de pagamentos PetCadernex (Woovi). Fica retido até o fim do atendimento.", v: reais(d.total) },
    { feito: liberado, t: "3. Atendimento finalizado · valor liberado", s: ehTutor ? `Taxas da plataforma: ${reais(d.total - d.repasse)}` : `Taxa PetCadernex descontada: ${reais(d.taxaProfissional)}`, v: liberado ? "liberado" : "aguardando" },
    { feito: enviado, t: "4. Pix enviado ao profissional",
      s: enviado ? `${d.repasseEm ? dataHora(d.repasseEm) : ""}${!ehTutor && d.chavePix ? " · chave " + d.chavePix : ""}`
        : d.repasseStatus === "cancelado" ? "Cancelado (valor devolvido ao tutor)" : "Será enviado ao finalizar o atendimento",
      v: reais(d.repasse) },
  ];
  const topo = y;
  etapas.forEach((e, i) => {
    const cy = topo - i * 44;
    if (i < etapas.length - 1) p.linha(52, cy - 9, 52, cy - 35, etapas[i + 1].feito ? VERDE : "#D1D5DB", 2, !etapas[i + 1].feito);
    p.circulo(52, cy, 9, e.feito ? VERDE : "#D1D5DB");
    if (e.feito) p.visto(52, cy);
    p.texto(72, cy + 2, e.t, 10.5, { negrito: true, cor: e.feito ? ESCURO : CINZA });
    p.texto(72, cy - 12, e.s, 8.5, { cor: CINZA });
    if (e.v) p.texto(555, cy + 2, e.v, 10.5, { negrito: true, alinhar: "dir", cor: e.feito ? ESCURO : CINZA });
  });
  y = topo - etapas.length * 44 - 4;

  // rodapé
  p.linha(40, 92, 555, 92);
  p.texto(40, 76, `Documento gerado pelo app PetCadernex em ${dataHora(new Date().toISOString())}. Pagamento processado via Pix pela Woovi.`, 8, { cor: CINZA });
  p.texto(40, 64, "Este comprovante registra a transação no app e não substitui nota fiscal do serviço.", 8, { cor: CINZA });
  p.texto(40, 52, `Código de verificação: ${d.pagamentoId}`, 8, { cor: CINZA });
  p.texto(555, 30, "petcadernex.com.br", 9, { negrito: true, cor: AZUL, alinhar: "dir" });

  p.marcaDagua("PetCadernex");
  return montarPdf(p);
}

/** Gera e baixa (ou compartilha, no celular) o comprovante */
export async function baixarComprovante(d: DadosComprovante) {
  const bytes = gerarComprovantePdf(d);
  const nome = `comprovante-petcadernex-${d.pagamentoId.slice(0, 8)}.pdf`;
  const blob = new Blob([bytes], { type: "application/pdf" });
  const arquivo = new File([blob], nome, { type: "application/pdf" });
  try {
    if (navigator.canShare?.({ files: [arquivo] })) { await navigator.share({ files: [arquivo], title: "Comprovante PetCadernex" }); return; }
  } catch (e) { if ((e as Error).name === "AbortError") return; }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
