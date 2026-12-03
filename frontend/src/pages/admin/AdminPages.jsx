import { useState } from "react";
import { Link } from "react-router-dom";
import { BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer, PieChart, Pie, Cell, Legend, LineChart, Line } from "recharts";
import { api, errMsg, useFetch, inr, fmtDate, label, assetUrl } from "../../api";
import { useToast } from "../../context/AppContext";
import { Async, Badge, Table, PageHead, Modal, Field, ActionButton } from "../../components/ui";

const COLORS = ["#0e7c86", "#f4a340", "#10243e", "#c0392b", "#7f8c8d", "#2e86c1"];
const Stat = ({ t, v }) => <div className="col-6 col-md-4 col-xl-3"><div className="panel stat"><div className="small text-muted">{t}</div><div className="num">{v}</div></div></div>;
const Pie1 = ({ title, data }) => (
  <div className="panel"><h6>{title}</h6>
    {data?.length ? <ResponsiveContainer width="100%" height={240}><PieChart><Pie data={data} dataKey="value" nameKey="name" outerRadius={80} label>{data.map((d, i) => <Cell key={d.name} fill={COLORS[i % COLORS.length]} />)}</Pie><Tooltip /><Legend /></PieChart></ResponsiveContainer> : <div className="text-muted py-4">No data yet</div>}
  </div>
);

export function Overview() {
  const state = useFetch("/admin/stats");
  const t = state.data?.totals;
  return (
    <>
      <PageHead title="Platform overview" />
      <Async state={state}>
        {t && <>
          <div className="row g-3 mb-3">
            <Stat t="Total users" v={t.users} /><Stat t="Tenants" v={t.tenants} /><Stat t="Property owners" v={t.owners} /><Stat t="Apartment listings" v={t.apartments} />
            <Stat t="Approved listings" v={t.approved} /><Stat t="Pending listings" v={t.pending} /><Stat t="Total bookings" v={t.bookings} /><Stat t="Revenue (successful payments)" v={inr(t.revenue)} />
            <Stat t="Open complaints" v={t.openComplaints} /><Stat t="Documents to verify" v={t.pendingDocs} />
          </div>
          <div className="row g-3">
            <div className="col-lg-6"><Pie1 title="Bookings by status" data={state.data.bookingsByStatus.map((d) => ({ ...d, name: label(d.name) }))} /></div>
            <div className="col-lg-6"><Pie1 title="Listings by status" data={state.data.listingsByStatus.map((d) => ({ ...d, name: label(d.name) }))} /></div>
          </div>
        </>}
      </Async>
    </>
  );
}

export function Analytics() {
  const state = useFetch("/admin/stats");
  const d = state.data;
  return (
    <>
      <PageHead title="Analytics" />
      <Async state={state}>
        {d && <div className="row g-3">
          <div className="col-lg-6"><div className="panel"><h6>Bookings per month (last 6 months)</h6><ResponsiveContainer width="100%" height={260}><BarChart data={d.monthly}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="month" /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="bookings" fill="#0e7c86" /></BarChart></ResponsiveContainer></div></div>
          <div className="col-lg-6"><div className="panel"><h6>Revenue per month (₹)</h6><ResponsiveContainer width="100%" height={260}><LineChart data={d.monthly}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="month" /><YAxis /><Tooltip formatter={(v) => inr(v)} /><Line dataKey="revenue" stroke="#f4a340" strokeWidth={3} /></LineChart></ResponsiveContainer></div></div>
          <div className="col-lg-6"><div className="panel"><h6>Approved listings by locality</h6>{d.topLocalities.length ? <ResponsiveContainer width="100%" height={260}><BarChart data={d.topLocalities} layout="vertical"><CartesianGrid strokeDasharray="3 3" /><XAxis type="number" allowDecimals={false} /><YAxis type="category" dataKey="name" width={100} /><Tooltip /><Bar dataKey="value" fill="#10243e" /></BarChart></ResponsiveContainer> : <div className="text-muted py-4">No data yet</div>}</div></div>
          <div className="col-lg-6"><Pie1 title="Complaints by status" data={d.complaintsByStatus.map((x) => ({ ...x, name: label(x.name) }))} /></div>
        </div>}
      </Async>
    </>
  );
}

export function Users() {
  const [role, setRole] = useState("");
  const state = useFetch(`/admin/users${role ? `?role=${role}` : ""}`);
  const toast = useToast();
  const [edit, setEdit] = useState(null);
  const suspend = async (u) => { try { const r = await api.patch(`/admin/users/${u.id}/suspend`, { suspended: !u.suspended }); toast(r.data.message); state.reload(); } catch (e) { toast(errMsg(e), "error"); } };
  const save = async (e) => {
    e.preventDefault();
    try { await api.put(`/admin/users/${edit.id}`, { name: edit.name, phone: edit.phone }); toast("User updated"); setEdit(null); state.reload(); } catch (err) { toast(errMsg(err), "error"); }
  };
  return (
    <>
      <PageHead title="User management"><select className="form-select form-select-sm" value={role} onChange={(e) => setRole(e.target.value)}><option value="">All users</option><option value="TENANT">Tenants</option><option value="OWNER">Property owners</option></select></PageHead>
      <Async state={state}>
        <Table rows={state.data?.users} cols={[
          { h: "ID", cell: (u) => u.id }, { h: "Name", cell: (u) => u.name }, { h: "Email", cell: (u) => u.email }, { h: "Phone", cell: (u) => u.phone },
          { h: "Role", cell: (u) => label(u.role) }, { h: "Joined", cell: (u) => fmtDate(u.createdAt) },
          { h: "Account", cell: (u) => <span className={`badge text-bg-${u.suspended ? "danger" : "success"}`}>{u.suspended ? "Suspended" : "Active"}</span> },
          { h: "", cell: (u) => <div className="d-flex gap-1"><button className="btn btn-sm btn-outline-primary" onClick={() => setEdit(u)}>Edit</button>
            <ActionButton className={`btn btn-sm ${u.suspended ? "btn-success" : "btn-outline-danger"}`} onClick={() => suspend(u)}>{u.suspended ? "Reactivate" : "Suspend"}</ActionButton></div> },
        ]} />
      </Async>
      {edit && <Modal title={`Edit ${edit.email}`} onClose={() => setEdit(null)}><form onSubmit={save}>
        <Field label="Name"><input className="form-control" required minLength={2} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
        <Field label="Phone"><input className="form-control" required value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></Field>
        <button className="btn btn-primary">Save</button></form></Modal>}
    </>
  );
}

export function Listings() {
  const [status, setStatus] = useState("");
  const state = useFetch(`/admin/apartments${status ? `?status=${status}` : ""}`);
  const toast = useToast();
  const [rej, setRej] = useState(null);
  const [note, setNote] = useState("");
  const review = async (id, s, n) => {
    try { const r = await api.patch(`/admin/apartments/${id}/review`, { status: s, note: n }); toast(r.data.message); setRej(null); setNote(""); state.reload(); } catch (e) { toast(errMsg(e), "error"); }
  };
  const del = async (a) => { if (!window.confirm(`Delete "${a.title}"?`)) return; try { await api.delete(`/admin/apartments/${a.id}`); toast("Listing deleted"); state.reload(); } catch (e) { toast(errMsg(e), "error"); } };
  return (
    <>
      <PageHead title="Listing management"><select className="form-select form-select-sm" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option><option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option></select></PageHead>
      <Async state={state}>
        <Table rows={state.data?.apartments} cols={[
          { h: "Listing", cell: (a) => <><Link to={`/apartments/${a.id}`}>{a.title}</Link><div className="small text-muted">{a.locality}</div></> },
          { h: "Owner", cell: (a) => a.owner.name }, { h: "Rent", cell: (a) => inr(a.rent) },
          { h: "Documents", cell: (a) => `${a.documents.filter((d) => d.status === "VERIFIED").length}/${a.documents.length} verified` },
          { h: "Status", cell: (a) => <><Badge s={a.status} />{a.adminNote && <div className="small text-muted">{a.adminNote}</div>}</> },
          { h: "", cell: (a) => <div className="d-flex gap-1 flex-wrap">
            {a.status !== "APPROVED" && <ActionButton className="btn btn-sm btn-success" onClick={() => review(a.id, "APPROVED")}>Approve</ActionButton>}
            {a.status !== "REJECTED" && <button className="btn btn-sm btn-outline-danger" onClick={() => setRej(a)}>Reject</button>}
            <button className="btn btn-sm btn-outline-secondary" onClick={() => del(a)}>Delete</button></div> },
        ]} />
      </Async>
      {rej && <Modal title={`Reject "${rej.title}"`} onClose={() => setRej(null)}>
        <Field label="Reason (sent to the owner)"><input className="form-control" required maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <button className="btn btn-danger" disabled={!note.trim()} onClick={() => review(rej.id, "REJECTED", note)}>Reject listing</button></Modal>}
    </>
  );
}

export function AdminBookings() {
  const state = useFetch("/admin/bookings");
  const toast = useToast();
  const set = async (id, status) => { try { const r = await api.patch(`/admin/bookings/${id}/status`, { status }); toast(r.data.message); state.reload(); } catch (e) { toast(errMsg(e), "error"); } };
  return (
    <>
      <PageHead title="Booking management" />
      <Async state={state}>
        <Table rows={state.data?.bookings} cols={[
          { h: "#", cell: (b) => b.id }, { h: "Apartment", cell: (b) => b.apartment.title }, { h: "Owner", cell: (b) => b.apartment.owner.name }, { h: "Tenant", cell: (b) => b.tenant.name },
          { h: "Move-in", cell: (b) => fmtDate(b.moveInDate) }, { h: "Months", cell: (b) => b.durationMonths }, { h: "Amount", cell: (b) => inr(b.totalAmount) },
          { h: "Paid", cell: (b) => (b.payments.some((p) => p.status === "SUCCESS") ? "Yes" : "No") }, { h: "Status", cell: (b) => <Badge s={b.status} /> },
          { h: "Set status", cell: (b) => ["PENDING", "APPROVED"].includes(b.status) ? <select className="form-select form-select-sm" value="" onChange={(e) => e.target.value && set(b.id, e.target.value)}>
            <option value="">Change...</option>{(b.status === "PENDING" ? ["APPROVED", "REJECTED", "CANCELLED"] : ["CANCELLED", "COMPLETED"]).map((s) => <option key={s} value={s}>{label(s)}</option>)}</select> : "-" },
        ]} />
      </Async>
    </>
  );
}

export function AdminPayments() {
  const state = useFetch("/admin/payments");
  return (
    <>
      <PageHead title="Payment records" />
      <Async state={state}>
        <Table rows={state.data?.payments} cols={[
          { h: "Date", cell: (p) => fmtDate(p.createdAt) }, { h: "Transaction", cell: (p) => <small>{p.transactionId}</small> }, { h: "Booking", cell: (p) => `#${p.booking.id} ${p.booking.apartment.title}` },
          { h: "Tenant", cell: (p) => p.booking.tenant.name }, { h: "Method", cell: (p) => label(p.method) }, { h: "Amount", cell: (p) => <strong>{inr(p.amount)}</strong> }, { h: "Status", cell: (p) => <Badge s={p.status} /> },
        ]} />
      </Async>
    </>
  );
}

export function AdminComplaints() {
  const state = useFetch("/admin/complaints");
  const toast = useToast();
  const set = async (id, status) => { try { await api.patch(`/admin/complaints/${id}`, { status }); toast("Complaint updated"); state.reload(); } catch (e) { toast(errMsg(e), "error"); } };
  return (
    <>
      <PageHead title="Complaint records" />
      <Async state={state}>
        <Table rows={state.data?.complaints} cols={[
          { h: "#", cell: (c) => c.id }, { h: "Date", cell: (c) => fmtDate(c.createdAt) }, { h: "Apartment", cell: (c) => c.apartment.title }, { h: "Tenant", cell: (c) => c.tenant.name },
          { h: "Category", cell: (c) => c.category }, { h: "Details", cell: (c) => <>{c.description}{c.imageUrl && <div><a href={assetUrl(c.imageUrl)} target="_blank" rel="noreferrer">Photo</a></div>}{c.ownerResponse && <div className="small text-muted">Owner: {c.ownerResponse}</div>}</> },
          { h: "Status", cell: (c) => <select className="form-select form-select-sm" value={c.status} onChange={(e) => set(c.id, e.target.value)}><option value="OPEN">Open</option><option value="IN_PROGRESS">In progress</option><option value="RESOLVED">Resolved</option></select> },
        ]} />
      </Async>
    </>
  );
}

// FR-16
export function Verification() {
  const [status, setStatus] = useState("PENDING");
  const state = useFetch(`/admin/documents?status=${status}`);
  const toast = useToast();
  const [rej, setRej] = useState(null);
  const [note, setNote] = useState("");
  const review = async (id, s, n) => {
    try { const r = await api.patch(`/admin/documents/${id}/review`, { status: s, note: n }); toast(r.data.message); setRej(null); setNote(""); state.reload(); } catch (e) { toast(errMsg(e), "error"); }
  };
  return (
    <>
      <PageHead title="Verification requests"><select className="form-select form-select-sm" value={status} onChange={(e) => setStatus(e.target.value)}><option value="PENDING">Pending</option><option value="VERIFIED">Verified</option><option value="REJECTED">Rejected</option></select></PageHead>
      <Async state={state}>
        <Table empty="No documents with this status" rows={state.data?.documents} cols={[
          { h: "Apartment", cell: (d) => d.apartment.title }, { h: "Owner", cell: (d) => d.apartment.owner.name }, { h: "Document", cell: (d) => <>{d.docType} · <a href={assetUrl(d.url)} target="_blank" rel="noreferrer">Open file</a></> },
          { h: "Uploaded", cell: (d) => fmtDate(d.uploadedAt) }, { h: "Status", cell: (d) => <Badge s={d.status} /> },
          { h: "Review history", cell: (d) => (d.reviewHistory?.length ? d.reviewHistory.map((h, i) => <div key={i} className="small">{fmtDate(h.at)} · {label(h.status)} by {h.by}{h.note && ` – ${h.note}`}</div>) : "-") },
          { h: "", cell: (d) => <div className="d-flex gap-1">{d.status !== "VERIFIED" && <ActionButton className="btn btn-sm btn-success" onClick={() => review(d.id, "VERIFIED")}>Verify</ActionButton>}{d.status !== "REJECTED" && <button className="btn btn-sm btn-outline-danger" onClick={() => setRej(d)}>Reject</button>}</div> },
        ]} />
      </Async>
      {rej && <Modal title="Reject document" onClose={() => setRej(null)}>
        <Field label="Reason (sent to owner)"><input className="form-control" required maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <button className="btn btn-danger" disabled={!note.trim()} onClick={() => review(rej.id, "REJECTED", note)}>Reject</button></Modal>}
    </>
  );
}

// FR-09: admin sends a notification (input: user ID, type, message)
export function SendNotification() {
  const users = useFetch("/admin/users");
  const toast = useToast();
  const [f, setF] = useState({ userId: "", type: "ANNOUNCEMENT", message: "" });
  const send = async (e) => {
    e.preventDefault();
    try { await api.post("/admin/notifications", f); toast("Notification sent"); setF({ ...f, message: "" }); } catch (err) { toast(errMsg(err), "error"); }
  };
  return (
    <>
      <PageHead title="Send notification" />
      <Async state={users}>
        <form className="panel" style={{ maxWidth: 560 }} onSubmit={send}>
          <Field label="Recipient"><select className="form-select" required value={f.userId} onChange={(e) => setF({ ...f, userId: e.target.value })}><option value="">Choose user</option>{users.data?.users.map((u) => <option key={u.id} value={u.id}>#{u.id} {u.name} ({label(u.role)})</option>)}</select></Field>
          <Field label="Type"><select className="form-select" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>{["ANNOUNCEMENT", "WARNING", "REMINDER", "GENERAL"].map((t) => <option key={t}>{t}</option>)}</select></Field>
          <Field label="Message"><textarea className="form-control" rows={3} required minLength={3} maxLength={500} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} /></Field>
          <button className="btn btn-primary">Send notification</button>
        </form>
      </Async>
    </>
  );
}
