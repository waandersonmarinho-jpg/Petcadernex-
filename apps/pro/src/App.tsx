import { lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { Layout, Protegido, AceiteRegrasPro } from "@petcadernex/shared";
import Entrada from "./Entrada";
import { Moderacao } from "@petcadernex/shared";
import Inicio from "./pages/Inicio";
const Agenda = lazy(() => import("./pages/Agenda"));
const Atendimento = lazy(() => import("./pages/Atendimento"));
const Financeiro = lazy(() => import("./pages/Financeiro"));
const Perfil = lazy(() => import("./pages/Perfil"));
import { AlertaPedidos } from "./alertaPedidos";

const menu = [
  { para: "/", icone: "/ic/inicio.png", texto: "Início" },
  { para: "/agenda", icone: "/ic/agenda.png", texto: "Agenda" },
  { para: "/financeiro", icone: "💰", texto: "Ganhos" },
  { para: "/perfil", icone: "/ic/ajustes.png", texto: "Ajustes" },
];

export default function App() {
  return (
    <Protegido tipo="cuidadora" login={<Entrada />}>
      <AceiteRegrasPro>
      <Layout marca="DogWalks" menu={menu}>
        <AlertaPedidos />
        <Suspense fallback={<div className="spinner" />}>
        <Routes>
          <Route path="/" element={<Inicio />} />
          <Route path="/agenda" element={<Agenda />} />
          <Route path="/atendimento/:id" element={<Atendimento />} />
          <Route path="/financeiro" element={<Financeiro />} />
          <Route path="/perfil" element={<Perfil />} />
          <Route path="/moderacao" element={<Moderacao />} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
        </Suspense>
      </Layout>
      </AceiteRegrasPro>
    </Protegido>
  );
}
