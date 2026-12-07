export const reais = (centavos?: number | null) =>
  ((centavos ?? 0) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const dataHora = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";

export const data = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString("pt-BR") : "";

export const hora = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "";

export const TIPOS_SERVICO: Record<string, string> = {
  visita: "Visita em casa",
  passeio: "Passeio (Dog walker)",
  hospedagem: "Hospedagem",
  creche: "Creche (day care)",
};

export const STATUS: Record<string, { texto: string; cor: string }> = {
  pendente: { texto: "Aguardando resposta", cor: "amarelo" },
  aceito: { texto: "Aceito · aguardando Pix", cor: "azul" },
  recusado: { texto: "Recusado", cor: "cinza" },
  pago: { texto: "Pago · pronto para retirar", cor: "verde" },
  em_andamento: { texto: "Em andamento", cor: "azul-forte" },
  concluido: { texto: "Concluído", cor: "verde" },
  cancelado: { texto: "Cancelado", cor: "cinza" },
  disputa: { texto: "Em análise", cor: "vermelho" },
};

export const CATEGORIAS: Record<string, string> = {
  pet_sitter: "🏠 Pet sitter",
  dog_walker: "🦮 Dog walker",
};

export const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export const CHECKLIST = [
  { chave: "comeu", texto: "Comeu" },
  { chave: "agua", texto: "Bebeu água" },
  { chave: "passeou", texto: "Passeou" },
  { chave: "xixi", texto: "Fez xixi" },
  { chave: "coco", texto: "Fez cocô" },
  { chave: "remedio", texto: "Tomou remédio" },
  { chave: "brincou", texto: "Brincou" },
];

export const soDigitos = (s: string) => s.replace(/\D/g, "");

/** Formata a distância em metros/quilômetros */
export const distancia = (m?: number | null) =>
  m == null ? "–" : m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(2).replace(".", ",")} km`;

export const duracao = (seg: number) => {
  const h = Math.floor(seg / 3600), m = Math.floor((seg % 3600) / 60), s = Math.floor(seg % 60);
  return h ? `${h}h${String(m).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
};
