// Taxas da plataforma (tabela "taxas" no banco)
import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import { reais } from "./format";

export type Taxas = {
  taxa_app_centavos: number; taxa_cliente_percent: number; taxa_profissional_percent: number;
  preco_minimo_centavos: number; passeio_preco_padrao_centavos: number; passeio_duracao_padrao_min: number;
};

export const TAXAS_PADRAO: Taxas = {
  taxa_app_centavos: 200, taxa_cliente_percent: 10, taxa_profissional_percent: 5,
  preco_minimo_centavos: 3500, passeio_preco_padrao_centavos: 3500, passeio_duracao_padrao_min: 40,
};

export function useTaxas() {
  const [taxas, setTaxas] = useState<Taxas>(TAXAS_PADRAO);
  useEffect(() => {
    supabase.from("taxas").select("*").eq("id", 1).maybeSingle().then(({ data }) => {
      if (data) setTaxas({ ...TAXAS_PADRAO, ...data, taxa_cliente_percent: Number(data.taxa_cliente_percent), taxa_profissional_percent: Number(data.taxa_profissional_percent) });
    });
  }, []);
  return taxas;
}

/** Mesma conta feita no banco em criar_agendamento() */
export function calcularValores(precoServico: number, t: Taxas) {
  const preco = Math.max(precoServico, t.preco_minimo_centavos);
  const taxaCliente = Math.round(preco * t.taxa_cliente_percent / 100);
  const taxaPro = Math.round(preco * t.taxa_profissional_percent / 100);
  return {
    preco, taxaCliente, taxaApp: t.taxa_app_centavos, taxaPro,
    total: preco + taxaCliente + t.taxa_app_centavos,
    repasse: preco - taxaPro,
  };
}

const pct = (n: number) => `${String(n).replace(".", ",")}%`;

/** Resumo de valores. visao "tutor" mostra o que ele paga; "pro" mostra o que a profissional recebe. */
export function ResumoValores({ visao, preco, taxaCliente, taxaApp, taxaPro, total, repasse, taxas }: {
  visao: "tutor" | "pro"; preco: number; taxaCliente: number; taxaApp: number; taxaPro: number;
  total: number; repasse: number; taxas?: Taxas;
}) {
  const t = taxas ?? TAXAS_PADRAO;
  return (
    <div className="resumo">
      <div><span>Serviço</span><span>{reais(preco)}</span></div>
      {visao === "tutor" ? <>
        <div><span>Taxa de serviço ({pct(t.taxa_cliente_percent)})</span><span>{reais(taxaCliente)}</span></div>
        <div><span>Taxa do app</span><span>{reais(taxaApp)}</span></div>
        <div className="resumo-total"><span>Total no Pix</span><span>{reais(total)}</span></div>
      </> : <>
        <div><span>Taxa da plataforma ({pct(t.taxa_profissional_percent)})</span><span>− {reais(taxaPro)}</span></div>
        <div className="resumo-total"><span>Você recebe</span><span>{reais(repasse)}</span></div>
      </>}
    </div>
  );
}
