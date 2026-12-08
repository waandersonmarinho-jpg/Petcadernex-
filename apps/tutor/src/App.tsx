import { Routes, Route, Navigate } from "react-router-dom";
import { AuthPage, Layout, Protegido } from "@petcadernex/shared";
import { Moderacao } from "@petcadernex/shared";
import Inicio from "./pages/Inicio";
import PetForm from "./pages/PetForm";
import Buscar from "./pages/Buscar";
import Online from "./pages/Online";
import Cuidadora from "./pages/Cuidadora";
import Agendamentos from "./pages/Agendamentos";
import Agendamento from "./pages/Agendamento";
import Perfil from "./pages/Perfil";

const menu = [
  { para: "/", icone: "🏠", texto: "Início" },
  { para: "/buscar", icone: "🔎", texto: "Buscar" },
  { para: "/online", icone: "📍", texto: "Online" },
  { para: "/agendamentos", icone: "📅", texto: "Agenda" },
  { para: "/perfil", icone: "⚙️", texto: "Ajustes" },
];

export default function App() {
  return (
    <Protegido tipo="tutor" login={
      <AuthPage tipo="tutor" titulo="PetCadernex" subtitulo="Cuidadoras de confiança para o seu cão" />
    }>
      <Layout marca="PetCadernex" menu={menu}>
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
      </Layout>
    </Protegido>
  );
}
