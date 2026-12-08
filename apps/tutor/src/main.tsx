import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { AuthProvider, iniciarTema, iniciarMonitorErros, ProtecaoErros } from "@petcadernex/shared";
import "@petcadernex/shared/src/styles.css";
import App from "./App";

iniciarTema();
iniciarMonitorErros("tutor");

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <ProtecaoErros><App /></ProtecaoErros>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
