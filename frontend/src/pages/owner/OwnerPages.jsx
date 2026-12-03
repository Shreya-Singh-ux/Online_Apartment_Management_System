import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { api, errMsg, useFetch, inr, fmtDate, label, assetUrl } from "../../api";
import { useToast } from "../../context/AppContext";
import { Async, Empty, Badge, Table, PageHead, Modal, Field, ActionButton } from "../../components/ui";
import { ReceiptModal } from "../../components/Shared";

function DocsModal({ apt, onClose, onChange }) {
  const docs = useFetch(`/apartments/${apt.id}/documents`);
  const toast = useToast();
  const [type, setType] = useState("Ownership proof");
  const [files, setFiles] = useState([]);
  const upload = async (e) => {
    e.preventDefault();
    const fd = new FormData(); fd.append("docType", type); files.forEach((f) => fd.append("documents", f));
    try { await api.post(`/apartments/${apt.id}/documents`, fd); toast("Documents uploaded"); setFiles([]); e.target.reset(); docs.reload(); onChange(); } catch (err) { toast(errMsg(err), "error"); }
  };
  return (
    <Modal title={`Documents – ${apt.title}`} onClose={onClose} wide>
      <form onSubmit={upload} className="row g-2 align-items-end mb-3">
        <div className="col-md-4"><Field label="Document type"><select className="form-select" value={type} onChange={(e) => setType(e.target.value)}>{["Ownership proof", "Electricity bill", "Tax receipt", "ID proof", "Other"].map((t) => <option key={t}>{t}</option>)}</select></Field></div>
        <div className="col-md-5"><Field label="Files (PDF, JPG, PNG · 5 MB)"><input type="file" multiple required accept=".pdf,.jpg,.jpeg,.png" className="form-control" onChange={(e) => setFiles([...e.target.files])} /></Field></div>
        <div className="col-md-3 mb-3"><button className="btn btn-primary w-100">Upload</button></div>
      </form>
      <Async state={docs}>
        <Table empty="No documents uploaded yet" rows={docs.data?.documents} cols={[
          { h: "Type", cell: (d) => d.docType }, { h: "File", cell: (d) => <a href={assetUrl(d.url)} target="_blank" rel="noreferrer">Open</a> },
          { h: "Status", cell: (d) => <Badge s={d.status} /> }, { h: "Uploaded", cell: (d) => fmtDate(d.uploadedAt) },
          { h: "Review history", cell: (d) => (d.reviewHistory?.length ? d.reviewHistory.map((h, i) => <div key={i} className="small">{fmtDate(h.at)}: {label(h.status)}{h.note && ` – ${h.note}`}</div>) : <span className="text-muted small">Awaiting review</span>) },
        ]} />
      </Async>
    </Modal>
  );
}

// FR-10 / FR-13
export function ManageApartments() {
  const state = useFetch("/apartments/mine");
  const toast = useToast();
  const [docsFor, setDocsFor] = useState(null);
  const list = state.data?.apartments || [];
  const toggle = async (a) => { try { await api.patch(`/apartments/${a.id}/availability`, { isAvailable: !a.isAvailable }); state.reload(); } catch (e) { toast(errMsg(e), "error"); } };
  const del = async (a) => {
    if (!window.confirm(`Delete "${a.title}"? This cannot be undone.`)) return;
    try { await api.delete(`/apartments/${a.id}`); toast("Listing deleted"); state.reload(); } catch (e) { toast(errMsg(e), "error"); }
  };
  return (
    <>
      <PageHead title="Manage apartments"><Link to="/owner/add" className="btn btn-primary btn-sm">Add apartment</Link></PageHead>
      <Async state={state} empty={!list.length && <Empty title="No listings yet" hint="Add your first apartment to start receiving requests."><Link to="/owner/add" className="btn btn-primary">Add apartment</Link></Empty>}>
        <Table rows={list} cols={[
          { h: "Apartment", cell: (a) => <><Link to={`/apartments/${a.id}`}>{a.title}</Link><div className="small text-muted">{a.locality} · {a.images.length} photo(s)</div></> },
          { h: "Rent", cell: (a) => inr(a.rent) },
          { h: "Approval", cell: (a) => <><Badge s={a.status} />{a.adminNote && <div className="small text-danger">{a.adminNote}</div>}</> },
          { h: "Documents", cell: (a) => <button className="btn btn-sm btn-link p-0" onClick={() => setDocsFor(a)}>{a.documents.length ? `${a.documents.filter((d) => d.status === "VERIFIED").length}/${a.documents.length} verified` : "Upload"}</button> },
          { h: "Availability", cell: (a) => <div className="form-check form-switch"><input className="form-check-input" type="checkbox" checked={a.isAvailable} onChange={() => toggle(a)} aria-label="Available" /></div> },
          { h: "", cell: (a) => <div className="d-flex gap-1"><Link className="btn btn-sm btn-outline-primary" to={`/owner/edit/${a.id}`}>Edit</Link><button className="btn btn-sm btn-outline-danger" onClick={() => del(a)}>Delete</button></div> },
        ]} />
      </Async>
      {docsFor && <DocsModal apt={docsFor} onClose={() => setDocsFor(null)} onChange={state.reload} />}
    </>
  );
}

// FR-04: approve / reject
export function BookingRequests() {
  const state = useFetch("/bookings/owner");
  const toast = useToast();
  const [rej, setRej] = useState(null);
  const [note, setNote] = useState("");
  const act = async (id, status, n) => {
    try { await api.patch(`/bookings/${id}/status`, { status, note: n }); toast(`Booking ${status.toLowerCase()}`); setRej(null); setNote(""); state.reload(); }
    catch (e) { toast(errMsg(e), "error"); }
  };
  return (
    <>
      <PageHead title="Booking requests" />
      <Async state={state}>
        <Table empty="No booking requests yet" rows={state.data?.bookings} cols={[
          { h: "#", cell: (b) => b.id }, { h: "Apartment", cell: (b) => b.apartment.title },
          { h: "Tenant", cell: (b) => <>{b.tenant.name}<div className="small text-muted">{b.tenant.phone}</div></> },
          { h: "Stay", cell: (b) => <>{fmtDate(b.moveInDate)}<div className="small text-muted">{b.durationMonths} months</div></> },
          { h: "Status", cell: (b) => <><Badge s={b.status} />{b.payments.some((p) => p.status === "SUCCESS") && <div className="small text-success">Paid</div>}</> },
          { h: "Action", cell: (b) => b.status === "PENDING" ? <div className="d-flex gap-1"><ActionButton className="btn btn-sm btn-success" onClick={() => act(b.id, "APPROVED")}>Approve</ActionButton><button className="btn btn-sm btn-outline-danger" onClick={() => setRej(b)}>Reject</button></div> : "-" },
        ]} />
      </Async>
      {rej && (
        <Modal title={`Reject booking #${rej.id}`} onClose={() => setRej(null)}>
          <Field label="Reason shown to the tenant (optional)"><input className="form-control" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          <button className="btn btn-danger" onClick={() => act(rej.id, "REJECTED", note)}>Reject request</button>
        </Modal>
      )}
    </>
  );
}

// FR-14
export function AvailabilityPage() {
  const apts = useFetch("/apartments/mine");
  const toast = useToast();
  const [sel, setSel] = useState("");
  const [ranges, setRanges] = useState([]);
  const [f, setF] = useState({ startDate: "", endDate: "", isAvailable: "false", note: "" });
  const list = apts.data?.apartments || [];
  const loadRanges = (id) => api.get(`/apartments/${id}/availability`).then((r) => setRanges(r.data.ranges)).catch((e) => toast(errMsg(e), "error"));
  useEffect(() => { if (sel) loadRanges(sel); else setRanges([]); }, [sel]); // eslint-disable-line

  const add = async (e) => {
    e.preventDefault();
    try { await api.post(`/apartments/${sel}/availability`, { ...f, isAvailable: f.isAvailable === "true" }); toast("Dates saved"); setF({ ...f, startDate: "", endDate: "", note: "" }); loadRanges(sel); }
    catch (err) { toast(errMsg(err), "error"); }
  };
  const remove = async (id) => { try { await api.delete(`/apartments/${sel}/availability/${id}`); loadRanges(sel); } catch (e) { toast(errMsg(e), "error"); } };
  const apt = list.find((a) => String(a.id) === sel);
  return (
    <>
      <PageHead title="Availability management" />
      <Async state={apts} empty={!list.length && <Empty title="No apartments yet" hint="Add an apartment first." />}>
        <div className="panel mb-3"><Field label="Choose apartment"><select className="form-select" value={sel} onChange={(e) => setSel(e.target.value)}><option value="">Select...</option>{list.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}</select></Field>
          {apt && <div>Overall status: <Badge s={apt.isAvailable ? "APPROVED" : "CANCELLED"} /> <span className="small text-muted">{apt.isAvailable ? "accepting requests" : "marked unavailable (toggle under Manage apartments)"}</span></div>}</div>
        {sel && <div className="row g-3">
          <div className="col-lg-5"><form className="panel" onSubmit={add}>
            <h5>Add date range</h5>
            <Field label="From"><input type="date" required className="form-control" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} /></Field>
            <Field label="To"><input type="date" required className="form-control" min={f.startDate} value={f.endDate} onChange={(e) => setF({ ...f, endDate: e.target.value })} /></Field>
            <Field label="Type"><select className="form-select" value={f.isAvailable} onChange={(e) => setF({ ...f, isAvailable: e.target.value })}><option value="false">Unavailable (blocks bookings)</option><option value="true">Available (shown to tenants)</option></select></Field>
            <Field label="Note (optional)"><input className="form-control" maxLength={200} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
            <button className="btn btn-primary">Save dates</button>
          </form></div>
          <div className="col-lg-7"><Table empty="No date ranges set" rows={ranges} cols={[
            { h: "From", cell: (r) => fmtDate(r.startDate) }, { h: "To", cell: (r) => fmtDate(r.endDate) },
            { h: "Type", cell: (r) => <span className={`badge text-bg-${r.isAvailable ? "success" : "danger"}`}>{r.isAvailable ? "Available" : "Unavailable"}</span> },
            { h: "Note", cell: (r) => r.note || "-" }, { h: "", cell: (r) => <button className="btn btn-sm btn-outline-danger" onClick={() => remove(r.id)}>Remove</button> },
          ]} /></div>
        </div>}
      </Async>
    </>
  );
}

export function OwnerPayments() {
  const state = useFetch("/payments/owner");
  const [receipt, setReceipt] = useState(null);
  const total = (state.data?.payments || []).filter((p) => p.status === "SUCCESS").reduce((s, p) => s + p.amount, 0);
  return (
    <>
      <PageHead title="Payment records">{state.data && <span className="fw-bold">Received: {inr(total)}</span>}</PageHead>
      <Async state={state}>
        <Table empty="No payments received yet" rows={state.data?.payments} cols={[
          { h: "Date", cell: (p) => fmtDate(p.createdAt) }, { h: "Apartment", cell: (p) => p.booking.apartment.title }, { h: "Tenant", cell: (p) => p.booking.tenant.name },
          { h: "Rent", cell: (p) => inr(p.rentAmount) }, { h: "Deposit", cell: (p) => inr(p.depositAmount) }, { h: "Maintenance", cell: (p) => inr(p.maintenanceAmount) },
          { h: "Total", cell: (p) => <strong>{inr(p.amount)}</strong> }, { h: "Status", cell: (p) => <Badge s={p.status} /> },
          { h: "", cell: (p) => p.status !== "FAILED" && <button className="btn btn-sm btn-outline-primary" onClick={() => setReceipt(p.id)}>Receipt</button> },
        ]} />
      </Async>
      {receipt && <ReceiptModal paymentId={receipt} onClose={() => setReceipt(null)} />}
    </>
  );
}

export function OwnerComplaints() {
  const state = useFetch("/complaints/owner");
  const toast = useToast();
  const [sel, setSel] = useState(null);
  const [r, setR] = useState({ response: "", status: "IN_PROGRESS" });
  const send = async (e) => {
    e.preventDefault();
    try { await api.patch(`/complaints/${sel.id}/respond`, r); toast("Response sent"); setSel(null); state.reload(); } catch (err) { toast(errMsg(err), "error"); }
  };
  return (
    <>
      <PageHead title="Complaints" />
      <Async state={state}>
        <Table empty="No complaints" rows={state.data?.complaints} cols={[
          { h: "#", cell: (c) => c.id }, { h: "Apartment", cell: (c) => c.apartment.title }, { h: "Tenant", cell: (c) => c.tenant.name },
          { h: "Category", cell: (c) => c.category }, { h: "Details", cell: (c) => <>{c.description}{c.imageUrl && <div><a href={assetUrl(c.imageUrl)} target="_blank" rel="noreferrer">View photo</a></div>}{c.ownerResponse && <div className="small text-muted">You: {c.ownerResponse}</div>}</> },
          { h: "Status", cell: (c) => <Badge s={c.status} /> }, { h: "", cell: (c) => c.status !== "RESOLVED" && <button className="btn btn-sm btn-primary" onClick={() => { setSel(c); setR({ response: "", status: "IN_PROGRESS" }); }}>Respond</button> },
        ]} />
      </Async>
      {sel && (
        <Modal title={`Respond to complaint #${sel.id}`} onClose={() => setSel(null)}>
          <form onSubmit={send}>
            <Field label="Your response"><textarea className="form-control" rows={3} required minLength={3} value={r.response} onChange={(e) => setR({ ...r, response: e.target.value })} /></Field>
            <Field label="Update status"><select className="form-select" value={r.status} onChange={(e) => setR({ ...r, status: e.target.value })}><option value="IN_PROGRESS">In progress</option><option value="RESOLVED">Resolved</option></select></Field>
            <button className="btn btn-primary">Send response</button>
          </form>
        </Modal>
      )}
    </>
  );
}
