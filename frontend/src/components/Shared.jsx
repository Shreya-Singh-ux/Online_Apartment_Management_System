import { useState } from "react";
import { useAuth, useToast } from "../context/AppContext";
import { api, errMsg, useFetch, fmtDate, inr, label } from "../api";
import { Async, Empty, Modal, PageHead, Field, ActionButton } from "./ui";

// Profile management for tenants and owners
export function ProfilePage() {
  const { user, saveUser } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ name: user.name, phone: user.phone });
  const [pw, setPw] = useState({ currentPassword: "", newPassword: "" });

  const saveProfile = async (e) => {
    e.preventDefault();
    try { const r = await api.put("/auth/me", form); saveUser(r.data.user); toast("Profile updated"); } catch (err) { toast(errMsg(err), "error"); }
  };
  const changePw = async (e) => {
    e.preventDefault();
    try { await api.put("/auth/me/password", pw); setPw({ currentPassword: "", newPassword: "" }); toast("Password changed"); } catch (err) { toast(errMsg(err), "error"); }
  };
  return (
    <>
      <PageHead title="My profile" />
      <div className="row g-3">
        <div className="col-lg-6"><form className="panel" onSubmit={saveProfile}>
          <h5 className="mb-3">Details</h5>
          <Field label="Email"><input className="form-control" value={user.email} disabled /></Field>
          <Field label="Role"><input className="form-control" value={label(user.role)} disabled /></Field>
          <Field label="Full name"><input className="form-control" required minLength={2} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Phone"><input className="form-control" required pattern="[0-9+\-\s]{10,15}" title="10 to 15 digits" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
          <button className="btn btn-primary">Save changes</button>
        </form></div>
        <div className="col-lg-6"><form className="panel" onSubmit={changePw}>
          <h5 className="mb-3">Change password</h5>
          <Field label="Current password"><input type="password" className="form-control" required value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} /></Field>
          <Field label="New password (8+ characters, letters and numbers)"><input type="password" className="form-control" required minLength={8} value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} /></Field>
          <button className="btn btn-outline-primary">Update password</button>
        </form></div>
      </div>
    </>
  );
}

// FR-09: in-app notification inbox (shared by all roles)
export function NotificationsPage() {
  const state = useFetch("/notifications");
  const toast = useToast();
  const list = state.data?.notifications || [];
  const markAll = async () => { try { await api.patch("/notifications/read-all"); state.reload(); } catch (e) { toast(errMsg(e), "error"); } };
  const mark = async (id) => { try { await api.patch(`/notifications/${id}/read`); state.reload(); } catch (e) { toast(errMsg(e), "error"); } };
  return (
    <>
      <PageHead title="Notifications">{state.data?.unread > 0 && <button className="btn btn-sm btn-outline-primary" onClick={markAll}>Mark all as read</button>}</PageHead>
      <Async state={state} empty={!list.length && <Empty title="No notifications yet" hint="Booking, payment and listing updates will appear here." />}>
        <div className="list-group">
          {list.map((n) => (
            <div key={n.id} className={`list-group-item d-flex justify-content-between gap-3 ${n.isRead ? "" : "bg-warning-subtle"}`}>
              <div><div className="small text-muted">{label(n.type)} · {fmtDate(n.createdAt)}</div>{n.message}</div>
              {!n.isRead && <button className="btn btn-sm btn-link text-nowrap" onClick={() => mark(n.id)}>Mark read</button>}
            </div>
          ))}
        </div>
      </Async>
    </>
  );
}

// FR-05: receipt viewer with print / save-as-PDF
export function ReceiptModal({ paymentId, onClose }) {
  const state = useFetch(`/payments/${paymentId}/receipt`);
  const p = state.data?.receipt;
  return (
    <Modal title="Payment receipt" onClose={onClose}>
      <Async state={state}>
        {p && (
          <>
            <div className="receipt">
              <div className="d-flex justify-content-between"><h5 className="brand mb-0">SmartStay</h5><div className="text-end small">Receipt no.<br /><strong>{p.receiptNo}</strong></div></div>
              <hr />
              <div className="row small mb-3">
                <div className="col-6">Tenant<br /><strong>{p.booking.tenant.name}</strong></div>
                <div className="col-6">Date<br /><strong>{fmtDate(p.createdAt)}</strong></div>
                <div className="col-6 mt-2">Apartment<br /><strong>{p.booking.apartment.title}</strong></div>
                <div className="col-6 mt-2">Booking<br /><strong>#{p.booking.id}</strong></div>
                <div className="col-6 mt-2">Transaction ID<br /><strong>{p.transactionId}</strong></div>
                <div className="col-6 mt-2">Method<br /><strong>{label(p.method)}{p.cardLast4 ? ` ending ${p.cardLast4}` : ""}</strong></div>
              </div>
              <table className="table table-sm">
                <tbody>
                  <tr><td>Monthly rent</td><td className="text-end">{inr(p.rentAmount)}</td></tr>
                  <tr><td>Security deposit</td><td className="text-end">{inr(p.depositAmount)}</td></tr>
                  <tr><td>Maintenance charges</td><td className="text-end">{inr(p.maintenanceAmount)}</td></tr>
                  <tr className="fw-bold"><td>Total paid</td><td className="text-end">{inr(p.amount)}</td></tr>
                </tbody>
              </table>
              <div className="small text-muted">Status: {label(p.status)}. Demonstration payment — no real money was charged.</div>
            </div>
            <button className="btn btn-primary mt-3" onClick={() => window.print()}>Print or save as PDF</button>
          </>
        )}
      </Async>
    </Modal>
  );
}

export { ActionButton };
