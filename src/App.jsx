import { Activity, BookOpen, GraduationCap, LayoutDashboard, Users } from "lucide-react";

const navItems = [
  { label: "Dashboard", icon: LayoutDashboard, active: true },
  { label: "Studentët", icon: GraduationCap },
  { label: "Pedagogët", icon: Users },
  { label: "Lëndët", icon: BookOpen },
  { label: "Analitika", icon: Activity },
];

export default function App() {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark">A</span><div><strong>APAS</strong><small>Academic Analytics</small></div></div>
        <div className="nav-caption">MENU KRYESORE</div>
        <nav>{navItems.map(({ label, icon: Icon, active }) => <a className={active ? "nav-item active" : "nav-item"} href="#" key={label}><Icon size={18}/><span>{label}</span></a>)}</nav>
        <div className="sidebar-footer"><span className="avatar">AD</span><div><strong>Administrator</strong><small>Administrator</small></div></div>
      </aside>
      <main className="main-content">
        <header className="topbar"><div><span className="eyebrow">UNIVERSITETI</span><strong>Academic Performance Analytics</strong></div><span className="status"><i/> Sistemi aktiv</span></header>
        <section className="page-heading"><div><span className="eyebrow">PËRMBLEDHJE</span><h1>Dashboard</h1><p>Mirë se vini në sistemin e analizimit të performancës akademike.</p></div><div className="academic-year">Viti akademik <strong>2026–2027</strong></div></section>
        <section className="welcome-panel"><div><span className="panel-kicker">APAS · ANALITIKA AKADEMIKE</span><h2>Vendimet më të mira fillojnë me të dhëna të qarta.</h2><p>Një platformë e centralizuar për menaxhimin dhe analizimin e performancës akademike.</p></div><div className="panel-symbol"><GraduationCap size={76}/></div></section>
        <section className="stat-grid">
          {[["Studentë të regjistruar","—","Të dhënat do të lidhen me API"],["Pedagogë","—","Të dhënat do të lidhen me API"],["Lëndë aktive","—","Të dhënat do të lidhen me API"],["Mesatarja e përgjithshme","—","Llogaritje nga databaza"]].map(([label,value,note])=><article className="stat-card" key={label}><span>{label}</span><strong>{value}</strong><small>{note}</small></article>)}
        </section>
        <section className="content-card"><div><span className="eyebrow">STATUSI I ZHVILLIMIT</span><h3>Ndërfaqja fillestare u krijua</h3><p>Ky është versioni bazë i frontend-it. Modulet, tabelat, grafiqet dhe të dhënat reale do të shtohen pasi të përfundojnë API-të dhe databaza.</p></div><span className="version-tag">Versioni 0.1.0</span></section>
      </main>
    </div>
  );
}
