import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { api } from "../api";

const AuthCtx = createContext(null);
const CompareCtx = createContext(null);
const ToastCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);
export const useCompare = () => useContext(CompareCtx);
export const useToast = () => useContext(ToastCtx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem("smartstay_user") || "null"));
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Confirm the stored token is still valid
    if (!localStorage.getItem("smartstay_token")) return setReady(true);
    api.get("/auth/me").then((r) => saveUser(r.data.user)).catch(() => {}).finally(() => setReady(true));
  }, []);

  const saveUser = (u) => { localStorage.setItem("smartstay_user", JSON.stringify(u)); setUser(u); };
  const login = (data) => { localStorage.setItem("smartstay_token", data.token); saveUser(data.user); };
  const logout = () => { localStorage.removeItem("smartstay_token"); localStorage.removeItem("smartstay_user"); setUser(null); };
  return <AuthCtx.Provider value={{ user, ready, login, logout, saveUser }}>{children}</AuthCtx.Provider>;
}

export function CompareProvider({ children }) {
  const [ids, setIds] = useState(() => JSON.parse(localStorage.getItem("smartstay_compare") || "[]"));
  const save = (v) => { setIds(v); localStorage.setItem("smartstay_compare", JSON.stringify(v)); };
  // Returns an error string if the apartment cannot be added
  const toggle = (id) => {
    if (ids.includes(id)) return save(ids.filter((i) => i !== id));
    if (ids.length >= 3) return "You can compare up to 3 apartments";
    save([...ids, id]);
  };
  return <CompareCtx.Provider value={{ ids, toggle, clear: () => save([]) }}>{children}</CompareCtx.Provider>;
}

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const toast = useCallback((message, type = "success") => {
    const id = Math.random();
    setItems((x) => [...x, { id, message, type }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 4500);
  }, []);
  return (
    <ToastCtx.Provider value={toast}>
      {children}
      <div className="toast-zone" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`alert alert-${t.type === "error" ? "danger" : "success"} shadow-sm py-2 mb-2`}>{t.message}</div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
