/// <reference types="vite/client" />
import { createClient } from "@supabase/supabase-js";

// Projeto Supabase do PetCadernex. A chave abaixo é a "publishable" (pública, feita
// para ficar no app); a segurança dos dados fica nas regras RLS do banco.
// Variáveis VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY, se existirem, têm prioridade.
const url = (import.meta.env.VITE_SUPABASE_URL as string) || "https://emagurqtdnjomofmcxtg.supabase.co";
const anon = (import.meta.env.VITE_SUPABASE_ANON_KEY as string) || "sb_publishable_tQQj9H6QzruFxMpL2RSPPg_S3VHhu1f";

if (!url || !anon) {
  console.error("Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no arquivo .env");
}

export const supabase = createClient(url, anon, {
  auth: { persistSession: true, autoRefreshToken: true },
});

/** Mensagem de erro amigável a partir de um erro do Supabase */
export function erroMsg(e: unknown): string {
  const m = (e as any)?.message ?? String(e);
  if (m.includes("Invalid login credentials")) return "E-mail ou senha incorretos.";
  if (m.includes("User already registered")) return "Este e-mail já tem cadastro.";
  if (m.includes("Password should be")) return "A senha precisa ter pelo menos 6 caracteres.";
  if (/banned/i.test(m)) return "Esta conta está suspensa. Fale com o suporte: contato@petcadernex.com.br";
  if (/rate limit|too many requests/i.test(m)) return "Muitas tentativas. Aguarde alguns minutos e tente de novo.";
  return m;
}

/** URL pública de um arquivo do bucket "publico" */
export function urlPublica(caminho?: string | null) {
  if (!caminho) return null;
  if (caminho.startsWith("http")) return caminho;
  return supabase.storage.from("publico").getPublicUrl(caminho).data.publicUrl;
}

/** Envia uma imagem (reduzida) para o bucket indicado e devolve o caminho */
export async function enviarImagem(bucket: "publico" | "visitas" | "documentos", pasta: string, arquivo: File) {
  const blob = await reduzirImagem(arquivo, 1600);
  const caminho = `${pasta}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const { error } = await supabase.storage.from(bucket).upload(caminho, blob, {
    contentType: "image/jpeg", upsert: false,
  });
  if (error) throw error;
  return caminho;
}

async function reduzirImagem(arquivo: File, max: number): Promise<Blob> {
  if (!arquivo.type.startsWith("image/")) return arquivo;
  const bmp = await createImageBitmap(arquivo);
  const escala = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * escala);
  canvas.height = Math.round(bmp.height * escala);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return await new Promise((ok) => canvas.toBlob((b) => ok(b ?? arquivo), "image/jpeg", 0.82));
}
