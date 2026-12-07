import { useEffect, useState } from "react";
import { supabase, useAuth } from "@petcadernex/shared";

export type Local = { lat: number; lng: number; origem: "gps" | "endereco" };

/** Localização do tutor: GPS do celular; se negado, o endereço salvo no perfil. */
export function useLocalizacao() {
  const { perfil } = useAuth();
  const [local, setLocal] = useState<Local | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  async function doEndereco() {
    if (!perfil) return;
    const { data } = await supabase.from("dados_privados").select("lat,lng").eq("id", perfil.id).single();
    if (data?.lat != null) setLocal({ lat: data.lat, lng: data.lng!, origem: "endereco" });
    else setErro("Ative o GPS ou cadastre seu endereço no Perfil para ver as cuidadoras da sua região.");
  }

  function atualizar() {
    setErro(null);
    if (!navigator.geolocation) { doEndereco(); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => setLocal({ lat: p.coords.latitude, lng: p.coords.longitude, origem: "gps" }),
      () => doEndereco(),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 });
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(atualizar, [perfil?.id]);
  return { local, erro, atualizar };
}
