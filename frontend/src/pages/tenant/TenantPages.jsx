import { useState } from "react";
import { Link } from "react-router-dom";
import { api, errMsg, useFetch, inr, fmtDate, label } from "../../api";
import { useToast } from "../../context/AppContext";
import { Async, Empty, Badge, Table, PageHead, Modal, Field, ActionButton } from "../../components/ui";
import ApartmentCard from "../../components/ApartmentCard";
import { ReceiptModal } from "../../components/Shared";

// FR-11
export function Wishlist() {
  const state = useFetch("/wishlist");
  const toast = useToast();
  const items = state.data?.items || [];
  const remove = async (id) => { try { await api.delete(`/wishlist/${id}`); toast("Removed from wishlist"); state.reload(); } catch (e) { toast(errMsg(e), "error"); } };
  return (
    <>
      <PageHead title="My wishlist" />
      <Async state={state} empty={!items.length && <Empty title="No saved apartments" hint="Tap Save on any listing to keep it here."><Link to="/apartments" className="btn btn-primary">Browse apartments</Link></Empty>}>
        <div className="row g-3">{items.map((i) => (
          <div className="col-md-6 col-xl-4" key={i.id}><ApartmentCard apt={i.apartment} wished onWishlist={(id) => remove(id)} /></div>
        ))}</div>
      </Async>
    </>
  );
}

const STEPS = ["Requested", "Approved", "Paid", "Completed"];
function progress(b) {
  const paid = b.payments.some((p) => p.status === "SUCCESS");
  if (b.status === "REJECTED" || b.status === "CANCELLED") return -1;
  if (b.status === "COMPLETED") return 3;
  if (paid) return 2;
  return b.status === "APPROVED" ? 1 : 0;
}

function PayModal({ booking, onClose, onDone }) {
  const toast = useToast();
  const [m, setM] = useState("UPI");
  const [f, setF] = useState({ cardNumber: "", expiry: "", cvv: "", upiId: "", bank: "" });
  const [err, setErr] = useState("");
  const total = booking.rent + booking.deposit + booking.maintenance;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const pay = async (e) => {
    e.preventDefault(); setErr("");
    try {
      const r = await api.post("/payments", { bookingId: booking.id, amount: total, method: m, ...f });
      toast(`${r.data.message}. Transaction ${r.data.payment.transactionId}`); onDone(r.data.payment.id);
    } catch (e2) { setErr(errMsg(e2)); onDone(null, true); }
  };
  return (
    <Modal title={`Pay for booking #${booking.id}`} onClose={onClose}>
      <table className="table table-sm">
        <tbody>
          <tr><td>Monthly rent</td><td className="text-end">{inr(booking.rent)}</td></tr>
          <tr><td>Security deposit</td><td className="text-end">{inr(booking.deposit)}</td></tr>
          <tr><td>Maintenance charges</td><td className="text-end">{inr(booking.maintenance)}</td></tr>
          <tr className="fw-bold"><td>Total payable</td><td className="text-end">{inr(total)}</td></tr>
        </tbody>
      </table>
      {err && <div className="alert alert-danger">{err}</div>}
      <form onSubmit={pay}>
        <Field label="Payment option"><select className="form-select" value={m} onChange={(e) => setM(e.target.value)}>
          <option value="UPI">UPI</option><option value="CARD">Credit / debit card</option><option value="NETBANKING">Net banking</option></select></Field>
        {m === "CARD" && <>
          <Field label="Card number"><input className="form-control" required inputMode="numeric" placeholder="4111 1111 1111 1111" value={f.cardNumber} onChange={set("cardNumber")} /></Field>
          <div className="row"><div className="col"><Field label="Expiry (MM/YY)"><input className="form-control" required placeholder="12/30" value={f.expiry} onChange={set("expiry")} /></Field></div>
            <div className="col"><Field label="CVV"><input className="form-control" required type="password" maxLength={3} value={f.cvv} onChange={set("cvv")} /></Field></div></div>
          <div className="small text-muted mb-3">Demo cards: 4111 1111 1111 1111 succeeds; 4000 0000 0000 0002 is declined.</div></>}
        {m === "UPI" && <Field label="UPI ID"><input className="form-control" required placeholder="name@bank" value={f.upiId} onChange={set("upiId")} /></Field>}
        {m === "NETBANKING" && <Field label="Bank"><select className="form-select" required value={f.bank} onChange={set("bank")}><option value="">Choose bank</option>{["State Bank of India", "HDFC Bank", "ICICI Bank", "Axis Bank"].map((b) => <option key={b}>{b}</option>)}</select></Field>}
        <button className="btn btn-amber w-100">Pay {inr(total)}</button>
        <div className="small text-muted mt-2">Simulated payment for demonstration. No real money is charged.</div>
      </form>
    </Modal>
  );
}

// FR-06
export function MyBookings() {
  const state = useFetch("/bookings/mine");
  const toast = useToast();
  const [pay, setPay] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [cancel, setCancel] = useState(null);
  const [reason, setReason] = useState("");
  const list = state.data?.bookings || [];

  const doCancel = async () => {
    try { await api.patch(`/bookings/${cancel.id}/cancel`, { reason }); toast("Booking cancelled"); setCancel(null); setReason(""); state.reload(); }
    catch (e) { toast(errMsg(e), "error"); setCancel(null); }
  };
  return (
    <>
      <PageHead title="My bookings" />
      <Async state={state} empty={!list.length && <Empty title="No bookings yet" hint="Find an apartment and send a booking request."><Link to="/apartments" className="btn btn-primary">Find an apartment</Link></Empty>}>
        <div className="d-grid gap-3">{list.map((b) => {
          const step = progress(b);
          const paid = b.payments.find((p) => p.status === "SUCCESS");
          return (
            <div className="panel" key={b.id}>
              <div className="d-flex flex-wrap justify-content-between gap-2">
                <div><div className="fw-bold">#{b.id} · <Link to={`/apartments/${b.apartment.id}`}>{b.apartment.title}</Link></div>
                  <div className="small text-muted">Booked on {fmtDate(b.bookingDate)} · Move-in {fmtDate(b.moveInDate)} · {b.durationMonths} months (until {fmtDate(b.endDate)})</div></div>
                <Badge s={b.status} />
              </div>
              {step >= 0 ? <div className="steps my-2">{STEPS.map((s, i) => <span key={s} className={i <= step ? "done" : ""}>{s}</span>)}</div> : null}
              <div className="small">Rent {inr(b.rent)} + deposit {inr(b.deposit)} + maintenance {inr(b.maintenance)} = <strong>{inr(b.totalAmount)}</strong></div>
              {b.ownerNote && <div className="small text-muted mt-1">Owner note: {b.ownerNote}</div>}
              {b.cancelledAt && <div className="small text-muted mt-1">Cancelled on {fmtDate(b.cancelledAt)}{b.cancelReason && `: ${b.cancelReason}`}{b.payments.some((p) => p.status === "REFUNDED") && " · Payment refunded (simulated)"}</div>}
              <div className="mt-2 d-flex gap-2 flex-wrap">
                {b.status === "APPROVED" && !paid && <button className="btn btn-sm btn-amber" onClick={() => setPay(b)}>Pay now</button>}
                {paid && <button className="btn btn-sm btn-outline-primary" onClick={() => setReceipt(paid.id)}>View receipt</button>}
                {["PENDING", "APPROVED"].includes(b.status) && <button className="btn btn-sm btn-outline-danger" onClick={() => setCancel(b)}>Cancel booking</button>}
              </div>
            </div>
          );
        })}</div>
      </Async>
      {pay && <PayModal booking={pay} onClose={() => setPay(null)} onDone={(id, failed) => { state.reload(); if (!failed) { setPay(null); setReceipt(id); } }} />}
      {receipt && <ReceiptModal paymentId={receipt} onClose={() => setReceipt(null)} />}
      {cancel && (
        <Modal title={`Cancel booking #${cancel.id}?`} onClose={() => setCancel(null)}>
          <p>Approved bookings can be cancelled up to 2 days before move-in. Any payment is refunded (simulated).</p>
          <Field label="Reason (optional)"><input className="form-control" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
          <div className="d-flex gap-2"><button className="btn btn-danger" onClick={doCancel}>Yes, cancel booking</button><button className="btn btn-outline-secondary" onClick={() => setCancel(null)}>Keep booking</button></div>
        </Modal>
      )}
    </>
  );
}

// FR-05 history + receipts
export function MyPayments() {
  const state = useFetch("/payments/mine");
  const [receipt, setReceipt] = useState(null);
  return (
    <>
      <PageHead title="Payment history & receipts" />
      <Async state={state}>
        <Table empty="No payments yet" rows={state.data?.payments} cols={[
          { h: "Date", cell: (p) => fmtDate(p.createdAt) }, { h: "Booking", cell: (p) => `#${p.booking.id} ${p.booking.apartment.title}` },
          { h: "Rent", cell: (p) => inr(p.rentAmount) }, { h: "Deposit", cell: (p) => inr(p.depositAmount) }, { h: "Maintenance", cell: (p) => inr(p.maintenanceAmount) },
          { h: "Total", cell: (p) => <strong>{inr(p.amount)}</strong> }, { h: "Method", cell: (p) => label(p.method) }, { h: "Status", cell: (p) => <Badge s={p.status} /> },
          { h: "Transaction", cell: (p) => <small>{p.transactionId}</small> },
          { h: "", cell: (p) => (p.status === "FAILED" ? <small className="text-danger">{p.failureReason}</small> : <button className="btn btn-sm btn-outline-primary" onClick={() => setReceipt(p.id)}>Receipt</button>) },
        ]} />
      </Async>
      {receipt && <ReceiptModal paymentId={receipt} onClose={() => setReceipt(null)} />}
    </>
  );
}

// FR-15
const CATS = ["Maintenance", "Cleanliness", "Safety", "Noise", "Billing", "Other"];
export function MyComplaints() {
  const list = useFetch("/complaints/mine");
  const bookings = useFetch("/bookings/mine");
  const toast = useToast();
  const [f, setF] = useState({ bookingId: "", category: "Maintenance", description: "" });
  const [file, setFile] = useState(null);
  const eligible = (bookings.data?.bookings || []).filter((b) => ["APPROVED", "COMPLETED"].includes(b.status));

  const submit = async (e) => {
    e.preventDefault();
    const fd = new FormData();
    Object.entries(f).forEach(([k, v]) => fd.append(k, v));
    if (file) fd.append("image", file);
    try { await api.post("/complaints", fd); toast("Complaint submitted"); setF({ bookingId: "", category: "Maintenance", description: "" }); setFile(null); e.target.reset(); list.reload(); }
    catch (err) { toast(errMsg(err), "error"); }
  };
  return (
    <>
      <PageHead title="Complaints" />
      <div className="row g-3">
        <div className="col-lg-5"><form className="panel" onSubmit={submit}>
          <h5>New complaint</h5>
          {!eligible.length && !bookings.loading && <div className="alert alert-info small">You can raise a complaint once you have an approved booking.</div>}
          <Field label="Booked apartment"><select className="form-select" required value={f.bookingId} onChange={(e) => setF({ ...f, bookingId: e.target.value })}>
            <option value="">Choose booking</option>{eligible.map((b) => <option key={b.id} value={b.id}>#{b.id} {b.apartment.title}</option>)}</select></Field>
          <Field label="Category"><select className="form-select" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{CATS.map((c) => <option key={c}>{c}</option>)}</select></Field>
          <Field label="Description"><textarea className="form-control" rows={4} required minLength={10} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
          <Field label="Photo (optional, JPG/PNG/WebP, max 5 MB)"><input type="file" accept=".jpg,.jpeg,.png,.webp" className="form-control" onChange={(e) => setFile(e.target.files[0] || null)} /></Field>
          <button className="btn btn-primary" disabled={!eligible.length}>Submit complaint</button>
        </form></div>
        <div className="col-lg-7">
          <Async state={list}>
            {!(list.data?.complaints.length) ? <Empty title="No complaints" hint="Anything you report will be tracked here." /> :
              <div className="d-grid gap-3">{list.data.complaints.map((c) => (
                <div className="panel" key={c.id}>
                  <div className="d-flex justify-content-between"><strong>#{c.id} {c.category} · {c.apartment.title}</strong><Badge s={c.status} /></div>
                  <div className="small text-muted">{fmtDate(c.createdAt)}</div><p className="mb-1 mt-2">{c.description}</p>
                  {c.ownerResponse && <div className="alert alert-light border small mb-0"><strong>Owner response:</strong> {c.ownerResponse}</div>}
                </div>))}</div>}
          </Async>
        </div>
      </div>
    </>
  );
}
