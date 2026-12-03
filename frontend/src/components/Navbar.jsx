import { useEffect, useState } from "react";
import { Link, NavLink, useNavigate, useLocation } from "react-router-dom";
import { useAuth, useCompare } from "../context/AppContext";
import { api } from "../api";

const home = (role) => ({ TENANT: "/tenant", OWNER: "/owner", ADMIN: "/admin" }[role]);

export default function Navbar() {
  const { user, logout } = useAuth();
  const { ids } = useCompare();
  const nav = useNavigate();
  const loc = useLocation();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!user) return setUnread(0);
    api.get("/notifications").then((r) => setUnread(r.data.unread)).catch(() => {});
  }, [user, loc.pathname]);

  return (
    <nav className="navbar navbar-expand-md nav-bar">
      <div className="container">
        <Link className="navbar-brand brand" to="/">Smart<span>Stay</span></Link>
        <button className="navbar-toggler border-0" data-bs-toggle="collapse" data-bs-target="#nav" aria-label="Menu" onClick={(e) => e.currentTarget.nextSibling.classList.toggle("show")}>
          <span className="navbar-toggler-icon" style={{ filter: "invert(1)" }} />
        </button>
        <div className="collapse navbar-collapse" id="nav">
          <ul className="navbar-nav me-auto">
            <li className="nav-item"><NavLink className="nav-link" to="/apartments">Browse apartments</NavLink></li>
            <li className="nav-item"><NavLink className="nav-link" to="/compare">Compare{ids.length ? ` (${ids.length})` : ""}</NavLink></li>
          </ul>
          <div className="d-flex align-items-center gap-2">
            {user ? (
              <>
                <Link to={home(user.role) + "/notifications"} className="nav-link position-relative px-2">
                  Alerts{unread > 0 && <span className="badge rounded-pill bg-warning text-dark ms-1">{unread}</span>}
                </Link>
                <Link to={home(user.role)} className="btn btn-sm btn-amber">{user.name.split(" ")[0]}'s dashboard</Link>
                <button className="btn btn-sm btn-outline-light" onClick={() => { logout(); nav("/"); }}>Log out</button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn btn-sm btn-outline-light">Log in</Link>
                <Link to="/register" className="btn btn-sm btn-amber">Create account</Link>
              </>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}
