import type { ReactNode } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { STATUS } from "../format";

export type ItemMenu = { para: string; icone: string; texto: string };

/** Mostra um ícone: caminho de imagem ("/ic/....png") ou emoji */
export function Icone({ icone, tam = 28 }: { icone: string; tam?: number }) {
  return icone.startsWith("/")
    ? <img className="icone-img" src={icone} alt="" width={tam} height={tam} />
    : <>{icone}</>;
}

export function Layout({ marca, menu, children }: { marca: string; menu: ItemMenu[]; children: ReactNode }) {
  return (
    <div className="app">
      <header className="topbar">
        <img src="/icon-192.png" alt="" width={30} height={30} />
        <span>{marca}</span>
      </header>
      <main className="conteudo">{children}</main>
      <nav className="bottomnav">
        {menu.map((m) => (
          <NavLink key={m.para} to={m.para} end={m.para === "/"}>
            <span className="ic"><Icone icone={m.icone} tam={28} /></span>
            <span>{m.texto}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

export function Cabecalho({ titulo, voltar = false, acao }: { titulo: string; voltar?: boolean; acao?: ReactNode }) {
  const nav = useNavigate();
  return (
    <div className="cabecalho">
      {voltar && <button className="voltar" onClick={() => nav(-1)} aria-label="Voltar">‹</button>}
      <h1>{titulo}</h1>
      {acao}
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status] ?? { texto: status, cor: "cinza" };
  return <span className={`badge ${s.cor}`}>{s.texto}</span>;
}

export function Carregando() {
  return <div className="centro pad"><div className="spinner" /></div>;
}

export function Avatar({ url, nome, tam = 48 }: { url?: string | null; nome?: string; tam?: number }) {
  return url
    ? <img src={url} alt="" className="avatar" style={{ width: tam, height: tam }} />
    : <div className="avatar avatar-ph" style={{ width: tam, height: tam, fontSize: tam * 0.4 }}>{(nome ?? "?").charAt(0).toUpperCase()}</div>;
}
