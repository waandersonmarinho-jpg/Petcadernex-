import { Routes, Route, Navigate } from "react-router-dom";
import { AuthPage, Layout, Protegido, AceiteRegrasPro } from "@petcadernex/shared";
import { Moderacao } from "@petcadernex/shared";
import Inicio from "./pages/Inicio";
import Agenda from "./pages/Agenda";
import Atendimento from "./pages/Atendimento";
import Financeiro from "./pages/Financeiro";
import Perfil from "./pages/Perfil";
import { AlertaPedidos } from "./alertaPedidos";

const menu = [
  { para: "/", icone: "🏠", texto: "Início" },
  { para: "/agenda", icone: "📅", texto: "Agenda" },
  { para: "/financeiro", icone: "💰", texto: "Ganhos" },
  { para: "/perfil", icone: "⚙️", texto: "Ajustes" },
];

export default function App() {
  return (
    <Protegido tipo="cuidadora" login={
      <AuthPage tipo="cuidadora" titulo="PetCadernex Pro" subtitulo="Área profissional para pet sitters e dog walkers" />
    }>
      <AceiteRegrasPro>
      <Layout marca="PetCadernex Pro" menu={menu}>
        <AlertaPedidos />
        <Routes>
          <Route path="/" element={<Inicio />} />
          <Route path="/agenda" element={<Agenda />} />
          <Route path="/atendimento/:id" element={<Atendimento />} />
          <Route path="/financeiro" element={<Financeiro />} />
          <Route path="/perfil" element={<Perfil />} />
          <Route path="/moderacao" element={<Moderacao />} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </Layout>
      </AceiteRegrasPro>
    </Protegido>
  );
}
