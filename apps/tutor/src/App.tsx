import { lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { Layout, Protegido } from "@petcadernex/shared";
import Entrada from "./Entrada";
import { Moderacao } from "@petcadernex/shared";
import Inicio from "./pages/Inicio";
const PetForm = lazy(() => import("./pages/PetForm"));
const Buscar = lazy(() => import("./pages/Buscar"));
const Online = lazy(() => import("./pages/Online"));
const Cuidadora = lazy(() => import("./pages/Cuidadora"));
const Agendamentos = lazy(() => import("./pages/Agendamentos"));
const Agendamento = lazy(() => import("./pages/Agendamento"));
const Perfil = lazy(() => import("./pages/Perfil"));

const menu = [
  { para: "/", icone: "/ic/inicio.png", texto: "Início" },
  { para: "/buscar", icone: "/ic/buscar.png", texto: "Buscar" },
  { para: "/online", icone: "/ic/online.png", texto: "Online" },
  { para: "/agendamentos", icone: "/ic/agenda.png", texto: "Agenda" },
  { para: "/perfil", icone: "/ic/ajustes.png", texto: "Ajustes" },
];

export default function App() {
  return (
    <Protegido tipo="tutor" login={<Entrada />}>
      <Layout marca="PetCadernex" menu={menu}>
        <Suspense fallback={<div className="spinner" />}>
        <Routes>
          <Route path="/" element={<Inicio />} />
          <Route path="/pets/:id" element={<PetForm />} />
          <Route path="/buscar" element={<Buscar />} />
          <Route path="/online" element={<Online />} />
          <Route path="/cuidadora/:id" element={<Cuidadora />} />
          <Route path="/agendamentos" element={<Agendamentos />} />
          <Route path="/agendamentos/:id" element={<Agendamento />} />
          <Route path="/perfil" element={<Perfil />} />
          <Route path="/moderacao" element={<Moderacao />} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
        </Suspense>
      </Layout>
    </Protegido>
  );
}
