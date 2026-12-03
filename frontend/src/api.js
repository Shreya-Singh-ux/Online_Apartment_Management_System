import axios from "axios";
import { useState, useEffect, useCallback } from "react";

export const API = import.meta.env.VITE_API_URL || "http://localhost:5000";
export const api = axios.create({ baseURL: API + "/api" });

api.interceptors.request.use((c) => {
  const t = localStorage.getItem("smartstay_token");
  if (t) c.headers.Authorization = "Bearer " + t;
  return c;
});
// An expired or invalid token while logged in sends the person back to login
api.interceptors.response.use((r) => r, (e) => {
  if (e.response?.status === 401 && localStorage.getItem("smartstay_token")) {
    localStorage.removeItem("smartstay_token");
    localStorage.removeItem("smartstay_user");
    window.location.href = "/login";
  }
  return Promise.reject(e);
});

export const errMsg = (e) => e.response?.data?.message || (e.request ? "Cannot reach the server. Is the backend running?" : e.message);
export const assetUrl = (u) => (!u ? "" : u.startsWith("http") ? u : API + u);
export const inr = (n) => "₹" + Number(n || 0).toLocaleString("en-IN");
export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "-");
export const label = (s) => (s || "").replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

// Small data-fetching hook: { data, loading, error, reload }
export function useFetch(url) {
  const [state, setState] = useState({ data: null, loading: !!url, error: "" });
  const load = useCallback(async () => {
    if (!url) return;
    setState((s) => ({ ...s, loading: true, error: "" }));
    try {
      const r = await api.get(url);
      setState({ data: r.data, loading: false, error: "" });
    } catch (e) {
      setState({ data: null, loading: false, error: errMsg(e) });
    }
  }, [url]);
  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load };
}
