// Alerta de pedido novo em qualquer tela do app Pro: latido repetido + aviso no topo.
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase, useAuth, alertaRepetido, pararAlerta, prepararSom, reais, TIPOS_SERVICO } from "@petcadernex/shared";

export function AlertaPedidos() {
  const { perfil } = useAuth();
  const nav = useNavigate();
  const [pedido, setPedido] = useState<any>(null);

  useEffect(() => { prepararSom(); }, []);

  useEffect(() => {
    if (!perfil) return;
    const canal = supabase.channel("alerta-pedidos")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "agendamentos", filter: `cuidadora_id=eq.${perfil.id}` },
        (msg) => {
          const a = msg.new as any;
          if (a.status !== "pendente") return;
          setPedido(a);
          alertaRepetido(6, 4000);
          const t = document.title;
          document.title = "🐾 Novo pedido! · PetCadernex Pro";
          setTimeout(() => { document.title = t; }, 30_000);
        })
      .subscribe();
    return () => { supabase.removeChannel(canal); pararAlerta(); };
  }, [perfil]);

  if (!pedido) return null;
  const fechar = () => { pararAlerta(); setPedido(null); };
  return (
    <div className="alerta-pedido" role="alert">
      <div className="alerta-pedido-ic">🐕</div>
      <div className="alerta-pedido-txt">
        <b>Novo pedido!</b>
        <span>{TIPOS_SERVICO[pedido.tipo_servico]} · você recebe {reais(pedido.repasse_centavos)}</span>
      </div>
      <button className="btn pequeno verde" onClick={() => { fechar(); nav("/"); }}>Ver</button>
      <button className="alerta-fechar" onClick={fechar} aria-label="Fechar">✕</button>
    </div>
  );
}
