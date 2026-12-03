import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../context/AppContext";

export default function DashboardLayout({ links, title }) {
  const { user } = useAuth();
  return (
    <div className="container-fluid">
      <div className="row">
        <aside className="col-md-3 col-lg-2 side p-3">
          <div className="mb-3 px-2"><div className="fw-bold">{user.name}</div><div className="small text-muted">{title}</div></div>
          <nav className="nav flex-md-column gap-1">
            {links.map(([to, text, end]) => <NavLink key={to} to={to} end={end} className="nav-link">{text}</NavLink>)}
          </nav>
        </aside>
        <main className="col-md-9 col-lg-10 p-3 p-lg-4"><Outlet /></main>
      </div>
    </div>
  );
}
