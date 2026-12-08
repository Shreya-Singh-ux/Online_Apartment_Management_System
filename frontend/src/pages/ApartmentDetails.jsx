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
  const [rev, setRev] = useState({ rating: 5, comment: "" });
  const [revBusy, setRevBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const a = state.data?.apartment;

  useEffect(() => {
    if (user?.role === "TENANT") api.get("/wishlist").then((r) => setWished(r.data.items.some((i) => i.apartmentId === Number(id)))).catch(() => {});
  }, [user, id]);

  useEffect(() => {
    if (!a?.reviews || !user) return;
    const mine = a.reviews.find((r) => r.tenantId === user.id);
    if (mine) setRev({ rating: mine.rating, comment: mine.comment });
  }, [a, user]);

  const toggleWish = async () => {
    try {
      if (wished) await api.delete(`/wishlist/${id}`); else await api.post(`/wishlist/${id}`);
      setWished(!wished); toast(wished ? "Removed from wishlist" : "Saved to wishlist");
    } catch (e) { toast(errMsg(e), "error"); }
  };
  const submitReview = async (e) => {
    e.preventDefault(); setRevBusy(true);
    try {
      const r = await api.post(`/apartments/${id}/reviews`, rev);
      toast(r.data.message); state.reload();
    } catch (err) { toast(errMsg(err), "error"); } finally { setRevBusy(false); }
  };
  const deleteReview = async () => {
    setRevBusy(true);
    try {
      await api.delete(`/apartments/${id}/reviews`);
      setRev({ rating: 5, comment: "" });
      toast("Review removed"); state.reload();
    } catch (err) { toast(errMsg(err), "error"); } finally { setRevBusy(false); }
  };
  const book = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      const r = await api.post("/bookings", { apartmentId: Number(id), ...form });
      toast(`Booking request #${r.data.bookingId} sent`);
      nav("/tenant/bookings");
    } catch (err) { toast(errMsg(err), "error"); } finally { setBusy(false); }
  };

  const backToSearch = () => {
    if (window.history.state?.idx > 0) nav(-1);
    else nav("/apartments");
  };

  return (
    <div className="container py-4">
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
        <div className="d-flex align-items-center gap-2 flex-wrap">
          <button type="button" className="btn-back" onClick={backToSearch}>&larr; Back to search</button>
          {a && <span className="small text-muted d-none d-sm-inline">/ {a.city} / {a.locality}</span>}
        </div>
        {a && (
          <div className="d-flex gap-2">
            {user?.role === "TENANT" && a.status === "APPROVED" && (
              <button type="button" className={`btn btn-sm rounded-pill px-3 ${wished ? "btn-amber" : "btn-outline-secondary"}`} onClick={toggleWish}>
                {wished ? "Saved" : "Save"}
              </button>
            )}
            <button type="button" className="btn btn-sm btn-outline-primary rounded-pill px-3" onClick={() => { const e = toggle(a.id); if (e) toast(e, "error"); }}>
              {ids.includes(a.id) ? "In compare" : "Compare"}
            </button>
          </div>
        )}
      </div>
      <Async state={state}>
        {a && (
          <div className="row g-4">
            <div className="col-lg-8">
              {a.status !== "APPROVED" && <div className="alert alert-warning">This listing is {label(a.status)} and not visible to the public.{a.adminNote && ` Admin note: ${a.adminNote}`}</div>}
              {a.images.length ? (
                <>
                  <div className="gallery-wrap">
                    <img className="gallery-main" src={assetUrl(a.images[pic]?.url)} alt={a.title} />
                    <span className="gallery-counter">{pic + 1} / {a.images.length}</span>
                  </div>
                  {a.images.length > 1 && (
                    <div className="d-flex gap-2 mt-2 flex-wrap">{a.images.map((im, i) => (
                      <img key={im.id} src={assetUrl(im.url)} alt={`Photo ${i + 1}`} className={`gallery-thumb ${i === pic ? "on" : ""}`} onClick={() => setPic(i)} />
                    ))}</div>
                  )}
                </>
              ) : <div className="thumb-empty rounded-4" style={{ aspectRatio: "16/10" }}>No photos uploaded yet</div>}

              <div className="panel mt-4">
                <div className="d-flex justify-content-between align-items-start flex-wrap gap-2">
                  <div>
                    <div className="d-flex align-items-center gap-2 flex-wrap">
                      <h1 className="h3 mb-1">{a.title}</h1>
                      {a.ratingCount > 0 && <span className="rating-pill">&#9733; {a.ratingAvg} ({a.ratingCount} review{a.ratingCount === 1 ? "" : "s"})</span>}
                    </div>
                    <div className="text-muted">{a.address}, {a.locality}, {a.city}</div>
                  </div>
                  <span className={`badge rounded-pill px-3 py-2 text-bg-${a.isAvailable ? "success" : "secondary"}`}>
                    {a.isAvailable ? "Available now" : "Currently unavailable"}
                  </span>
                </div>

                <div className="spec-grid my-3">
                  <div className="spec-item"><div className="spec-k">Configuration</div><div className="spec-v">{a.bedrooms === 0 ? "Studio" : `${a.bedrooms} BHK`}</div></div>
                  <div className="spec-item"><div className="spec-k">Property Type</div><div className="spec-v">{a.type}</div></div>
                  <div className="spec-item"><div className="spec-k">Furnishing</div><div className="spec-v">{label(a.furnishing)}</div></div>
                  <div className="spec-item"><div className="spec-k">Monthly Rent</div><div className="spec-v">{inr(a.rent)}</div></div>
                </div>

                <h5 className="mt-3">About this property</h5>
                <p className="text-secondary mb-4" style={{ whiteSpace: "pre-line", lineHeight: 1.65 }}>{a.description}</p>

                <h5>Amenities</h5>
                <div className="mb-4">{a.amenities.length ? a.amenities.map((x) => <span key={x} className="chip">&#10003; {x}</span>) : <span className="text-muted">None listed</span>}</div>

                {a.availability.length > 0 && (
                  <div className="mb-4"><h5>Availability calendar</h5><ul className="list-unstyled mb-0">
                    {a.availability.map((r) => <li key={r.id} className="mb-1"><span className={`badge text-bg-${r.isAvailable ? "success" : "danger"} me-2`}>{r.isAvailable ? "Open" : "Blocked"}</span>{fmtDate(r.startDate)} – {fmtDate(r.endDate)}{r.note && <span className="text-muted"> ({r.note})</span>}</li>)}
                  </ul></div>
                )}

                {a.proximity && (
                  <div className="mb-4">
                    <h5 className="mb-2">Nearby Essentials &amp; Proximity</h5>
                    <div className="prox-grid">
                      {[
                        ["metro", "M", "Metro Station"],
                        ["hospital", "+", "Hospital"],
                        ["market", "S", "Market / Mall"],
                        ["hub", "H", "IT Hub / Campus"],
                      ].map(([cat, badge, title]) => {
                        const item = a.proximity[cat];
                        if (!item) return null;
                        const time = item.distanceKm <= 1.2 ? `~${item.walkMins} min walk` : `~${item.driveMins} min drive`;
                        return (
                          <div className="prox-card" key={cat}>
                            <span className={`prox-icon ${cat}`}>{badge}</span>
                            <div className="small">
                              <div className="text-muted" style={{ fontSize: ".72rem", fontWeight: 700, textTransform: "uppercase" }}>{title}</div>
                              <div className="fw-semibold text-dark">{item.name}</div>
                              <div className="text-muted">{item.distanceKm} km · {time}</div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <h5 className="mb-2">Location &amp; neighborhood</h5>
                <MapView apartments={[a]} single />
              </div>

              <div className="panel mt-4">
                <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
                  <h5 className="mb-0">Verified Tenant Reviews</h5>
                  {a.ratingCount > 0 ? <span className="rating-pill">&#9733; {a.ratingAvg} average · {a.ratingCount} review{a.ratingCount === 1 ? "" : "s"}</span> : <span className="small text-muted">No reviews yet</span>}
                </div>

                {a.canReview ? (
                  <form className="owner-box mb-3" onSubmit={submitReview}>
                    <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
                      <span className="small fw-semibold">Your rating</span>
                      <div>{[1, 2, 3, 4, 5].map((n) => (
                        <button key={n} type="button" className={`star-btn ${rev.rating >= n ? "on" : ""}`} onClick={() => setRev({ ...rev, rating: n })} aria-label={`${n} stars`}>&#9733;</button>
                      ))}</div>
                    </div>
                    <textarea className="form-control mb-2" rows={2} required minLength={5} maxLength={1000} placeholder="Share your experience with the apartment and owner..." value={rev.comment} onChange={(e) => setRev({ ...rev, comment: e.target.value })} />
                    <div className="d-flex gap-2">
                      <button className="btn btn-primary btn-sm" disabled={revBusy}>{revBusy ? "Saving..." : a.reviews?.some((r) => r.tenantId === user?.id) ? "Update review" : "Submit review"}</button>
                      {a.reviews?.some((r) => r.tenantId === user?.id) && (
                        <button type="button" className="btn btn-outline-danger btn-sm" disabled={revBusy} onClick={deleteReview}>Remove</button>
                      )}
                    </div>
                  </form>
                ) : (
                  <div className="small text-muted mb-3">Tenants with an approved or completed booking for this apartment can leave a verified review.</div>
                )}

                {a.reviews?.length ? (
                  <div className="d-flex flex-column gap-2">
                    {a.reviews.map((r) => (
                      <div key={r.id} className="border rounded-3 p-3 bg-light-subtle">
                        <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
                          <strong>{r.tenant?.name || "Verified Tenant"}</strong>
                          <span className="small text-muted">{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)} · {fmtDate(r.updatedAt)}</span>
                        </div>
                        <p className="mb-0 mt-1 text-secondary small" style={{ whiteSpace: "pre-line" }}>{r.comment}</p>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>

            <div className="col-lg-4">
              <div className="panel-elevated position-sticky" style={{ top: 18 }}>
                <div className="d-flex justify-content-between align-items-baseline border-bottom pb-3 mb-3">
                  <div className="price fs-3">{inr(a.rent)}<small className="text-muted fw-normal fs-6"> /month</small></div>
                  <span className="small text-muted">Move-in estimate</span>
                </div>
                <table className="table table-sm table-borderless mb-3">
                  <tbody>
                    <tr><td className="text-muted">First month rent</td><td className="text-end">{inr(a.rent)}</td></tr>
                    <tr><td className="text-muted">Security deposit</td><td className="text-end">{inr(a.deposit)}</td></tr>
                    <tr><td className="text-muted">Maintenance</td><td className="text-end">{inr(a.maintenance)}</td></tr>
                    <tr className="fw-bold border-top"><td className="pt-2">Payable on approval</td><td className="text-end pt-2">{inr(a.rent + a.deposit + a.maintenance)}</td></tr>
                  </tbody>
                </table>
                <div className="owner-box small mb-3">
                  <div className="text-muted" style={{ fontSize: ".73rem", textTransform: "uppercase", letterSpacing: ".04em", fontWeight: 700 }}>Property Owner</div>
                  <strong className="d-block mt-1">{a.owner.name}</strong>
                  {a.owner.phone ? <div className="text-muted mt-1">{a.owner.phone} · {a.owner.email}</div> : <div className="mt-1"><Link to="/login">Log in</Link> to see contact details</div>}
                </div>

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
