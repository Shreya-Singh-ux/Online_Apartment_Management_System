import { useState, useEffect } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { api, errMsg, useFetch, inr, fmtDate, label, assetUrl } from "../api";
import { useAuth, useCompare, useToast } from "../context/AppContext";
import { MapView } from "../components/Maps";
import { Async, ErrorBox } from "../components/ui";

export default function ApartmentDetails() {
  const { id } = useParams();
  const state = useFetch(`/apartments/${id}`);
  const { user } = useAuth();
  const { ids, toggle } = useCompare();
  const toast = useToast();
  const nav = useNavigate();
  const [pic, setPic] = useState(0);
  const [wished, setWished] = useState(false);
  const [form, setForm] = useState({ moveInDate: "", durationMonths: 6 });
  const [busy, setBusy] = useState(false);
  const a = state.data?.apartment;

  useEffect(() => {
    if (user?.role === "TENANT") api.get("/wishlist").then((r) => setWished(r.data.items.some((i) => i.apartmentId === Number(id)))).catch(() => {});
  }, [user, id]);

  const toggleWish = async () => {
    try {
      if (wished) await api.delete(`/wishlist/${id}`); else await api.post(`/wishlist/${id}`);
      setWished(!wished); toast(wished ? "Removed from wishlist" : "Saved to wishlist");
    } catch (e) { toast(errMsg(e), "error"); }
  };
  const book = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      const r = await api.post("/bookings", { apartmentId: Number(id), ...form });
      toast(`Booking request #${r.data.bookingId} sent`);
      nav("/tenant/bookings");
    } catch (err) { toast(errMsg(err), "error"); } finally { setBusy(false); }
  };

  return (
    <div className="container py-4">
      <Link to="/apartments" className="small">&larr; Back to search</Link>
      <Async state={state}>
        {a && (
          <div className="row g-4 mt-1">
            <div className="col-lg-8">
              {a.status !== "APPROVED" && <div className="alert alert-warning">This listing is {label(a.status)} and not visible to the public.{a.adminNote && ` Admin note: ${a.adminNote}`}</div>}
              {a.images.length ? (
                <>
                  <img className="gallery-main" src={assetUrl(a.images[pic]?.url)} alt={a.title} />
                  <div className="d-flex gap-2 mt-2 flex-wrap">{a.images.map((im, i) => (
                    <img key={im.id} src={assetUrl(im.url)} alt={`Photo ${i + 1}`} className={`gallery-thumb ${i === pic ? "on" : ""}`} onClick={() => setPic(i)} />
                  ))}</div>
                </>
              ) : <div className="thumb-empty" style={{ aspectRatio: "16/10" }}>No photos uploaded yet</div>}

              <h1 className="h3 mt-4">{a.title}</h1>
              <div className="text-muted">{a.address}, {a.locality}, {a.city}</div>
              <div className="my-3">
                <span className="chip">{a.bedrooms === 0 ? "Studio" : `${a.bedrooms} BHK`}</span><span className="chip">{a.type}</span><span className="chip">{label(a.furnishing)}</span>
                <span className={`badge text-bg-${a.isAvailable ? "success" : "secondary"} ms-1`}>{a.isAvailable ? "Available" : "Unavailable"}</span>
              </div>
              <p style={{ whiteSpace: "pre-line" }}>{a.description}</p>
              <h5>Amenities</h5>
              <div className="mb-4">{a.amenities.length ? a.amenities.map((x) => <span key={x} className="chip">{x}</span>) : <span className="text-muted">None listed</span>}</div>
              {a.availability.length > 0 && (
                <div className="mb-4"><h5>Availability calendar</h5><ul className="list-unstyled mb-0">
                  {a.availability.map((r) => <li key={r.id}><span className={`badge text-bg-${r.isAvailable ? "success" : "danger"} me-2`}>{r.isAvailable ? "Open" : "Blocked"}</span>{fmtDate(r.startDate)} – {fmtDate(r.endDate)}{r.note && <span className="text-muted"> ({r.note})</span>}</li>)}
                </ul></div>
              )}
              <h5>Location</h5>
              <MapView apartments={[a]} single />
            </div>

            <div className="col-lg-4">
              <div className="panel position-sticky" style={{ top: 16 }}>
                <div className="price fs-3">{inr(a.rent)}<small className="text-muted fw-normal fs-6"> /month</small></div>
                <table className="table table-sm mt-2">
                  <tbody>
                    <tr><td>Security deposit</td><td className="text-end">{inr(a.deposit)}</td></tr>
                    <tr><td>Maintenance</td><td className="text-end">{inr(a.maintenance)}</td></tr>
                    <tr className="fw-bold"><td>Payable on approval</td><td className="text-end">{inr(a.rent + a.deposit + a.maintenance)}</td></tr>
                  </tbody>
                </table>
                <div className="small mb-3"><strong>Listed by {a.owner.name}</strong>{a.owner.phone ? <><br />{a.owner.phone} · {a.owner.email}</> : <><br /><Link to="/login">Log in</Link> to see contact details</>}</div>

                {user?.role === "TENANT" && a.status === "APPROVED" ? (
                  <form onSubmit={book}>
                    <label className="form-label small fw-semibold">Move-in date</label>
                    <input type="date" required className="form-control mb-2" min={new Date().toISOString().slice(0, 10)} value={form.moveInDate} onChange={(e) => setForm({ ...form, moveInDate: e.target.value })} />
                    <label className="form-label small fw-semibold">Rental duration</label>
                    <select className="form-select mb-3" value={form.durationMonths} onChange={(e) => setForm({ ...form, durationMonths: Number(e.target.value) })}>
                      {[1, 3, 6, 9, 12, 18, 24].map((m) => <option key={m} value={m}>{m} month{m > 1 ? "s" : ""}</option>)}
                    </select>
                    <button className="btn btn-amber w-100 mb-2" disabled={busy || !a.isAvailable}>{!a.isAvailable ? "Currently unavailable" : busy ? "Sending..." : "Request to book"}</button>
                    <div className="d-flex gap-2">
                      <button type="button" className={`btn btn-sm flex-fill ${wished ? "btn-amber" : "btn-outline-secondary"}`} onClick={toggleWish}>{wished ? "Saved" : "Save to wishlist"}</button>
                      <button type="button" className="btn btn-sm btn-outline-primary flex-fill" onClick={() => { const e = toggle(a.id); if (e) toast(e, "error"); }}>{ids.includes(a.id) ? "Remove from compare" : "Compare"}</button>
                    </div>
                  </form>
                ) : !user ? (
                  <Link to="/login" className="btn btn-primary w-100">Log in to book</Link>
                ) : user.role !== "TENANT" ? <div className="text-muted small">Only tenant accounts can book apartments.</div> : null}
              </div>
            </div>
          </div>
        )}
      </Async>
    </div>
  );
}
