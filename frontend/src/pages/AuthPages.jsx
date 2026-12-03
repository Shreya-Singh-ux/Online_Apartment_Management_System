import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, errMsg } from "../api";
import { useAuth, useToast } from "../context/AppContext";
import { Field } from "../components/ui";

const home = (r) => ({ TENANT: "/tenant", OWNER: "/owner", ADMIN: "/admin" }[r]);

function Shell({ title, sub, children }) {
  return (
    <div className="container py-5" style={{ maxWidth: 520 }}>
      <div className="panel p-4"><h1 className="h3">{title}</h1><p className="text-muted">{sub}</p>{children}</div>
    </div>
  );
}

function useAuthSubmit(path) {
  const { login } = useAuth();
  const nav = useNavigate();
  const toast = useToast();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (body) => {
    setError(""); setBusy(true);
    try {
      const r = await api.post(path, body);
      login(r.data);
      toast(r.data.message);
      nav(home(r.data.user.role));
    } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  };
  return { submit, error, busy };
}

export function Login() {
  const [f, setF] = useState({ email: "", password: "" });
  const { submit, error, busy } = useAuthSubmit("/auth/login");
  return (
    <Shell title="Welcome back" sub="Log in to manage your bookings or listings.">
      {error && <div className="alert alert-danger">{error}</div>}
      <form onSubmit={(e) => { e.preventDefault(); submit(f); }}>
        <Field label="Email"><input type="email" required className="form-control" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Password"><input type="password" required className="form-control" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
        <button className="btn btn-primary w-100" disabled={busy}>{busy ? "Logging in..." : "Log in"}</button>
      </form>
      <div className="mt-3 small">New here? <Link to="/register">Create an account</Link> · <Link to="/admin/login">Administrator login</Link></div>
    </Shell>
  );
}

export function AdminLogin() {
  const [f, setF] = useState({ email: "", password: "" });
  const { submit, error, busy } = useAuthSubmit("/auth/admin-login");
  return (
    <Shell title="Administrator login" sub="Authorised staff only.">
      {error && <div className="alert alert-danger">{error}</div>}
      <form onSubmit={(e) => { e.preventDefault(); submit(f); }}>
        <Field label="Admin email"><input type="email" required className="form-control" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Password"><input type="password" required className="form-control" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
        <button className="btn btn-primary w-100" disabled={busy}>{busy ? "Checking..." : "Log in as admin"}</button>
      </form>
    </Shell>
  );
}

export function Register() {
  const [f, setF] = useState({ name: "", email: "", phone: "", password: "", role: "TENANT" });
  const [errs, setErrs] = useState({});
  const { submit, error, busy } = useAuthSubmit("/auth/register");
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const validate = () => {
    const e = {};
    if (f.name.trim().length < 2) e.name = "Enter your full name";
    if (!/^\S+@\S+\.\S+$/.test(f.email)) e.email = "Enter a valid email";
    if (!/^[0-9+\-\s]{10,15}$/.test(f.phone)) e.phone = "Enter a 10 to 15 digit phone number";
    if (f.password.length < 8 || !/[A-Za-z]/.test(f.password) || !/[0-9]/.test(f.password)) e.password = "Use 8+ characters with letters and numbers";
    setErrs(e);
    return !Object.keys(e).length;
  };
  return (
    <Shell title="Create your account" sub="Free for tenants and property owners.">
      {error && <div className="alert alert-danger">{error}</div>}
      <form noValidate onSubmit={(e) => { e.preventDefault(); if (validate()) submit(f); }}>
        <Field label="I am a">
          <div className="btn-group w-100">
            {[["TENANT", "Tenant looking for a home"], ["OWNER", "Property owner"]].map(([v, t]) => (
              <button type="button" key={v} className={`btn ${f.role === v ? "btn-primary" : "btn-outline-primary"}`} onClick={() => setF({ ...f, role: v })}>{t}</button>
            ))}
          </div>
        </Field>
        <Field label="Full name" error={errs.name}><input className="form-control" value={f.name} onChange={set("name")} /></Field>
        <Field label="Email" error={errs.email}><input type="email" className="form-control" value={f.email} onChange={set("email")} /></Field>
        <Field label="Phone number" error={errs.phone}><input className="form-control" value={f.phone} onChange={set("phone")} /></Field>
        <Field label="Password" error={errs.password}><input type="password" className="form-control" value={f.password} onChange={set("password")} /></Field>
        <button className="btn btn-primary w-100" disabled={busy}>{busy ? "Creating account..." : "Create account"}</button>
      </form>
      <div className="mt-3 small">Already registered? <Link to="/login">Log in</Link></div>
    </Shell>
  );
}
