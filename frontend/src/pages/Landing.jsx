import { useNavigate, Link } from "react-router-dom";
import { useState } from "react";
import { useFetch } from "../api";
import ApartmentCard from "../components/ApartmentCard";
import { Async, Empty } from "../components/ui";

export default function Landing() {
  const nav = useNavigate();
  const [f, setF] = useState({ q: "", bedrooms: "", maxPrice: "" });
  const featured = useFetch("/apartments?sort=newest");
  const go = (e) => {
    e.preventDefault();
    const p = new URLSearchParams(Object.entries(f).filter(([, v]) => v));
    nav("/apartments?" + p.toString());
  };
  const list = (featured.data?.apartments || []).slice(0, 6);

  return (
    <>
      <section className="hero">
        <div className="container">
          <h1>Rent a verified apartment without the back-and-forth.</h1>
          <p className="mt-3 fs-5">Browse approved listings on a map, compare three at a time, send a booking request and pay online. Owners reply inside the app.</p>
          <div className="mt-4 d-flex gap-2 flex-wrap">
            <Link to="/register" className="btn btn-amber btn-lg">Create a free account</Link>
            <Link to="/apartments?view=map" className="btn btn-outline-light btn-lg">Browse on the map</Link>
          </div>
        </div>
      </section>
      <div className="container">
        <form className="search-panel row g-2 align-items-end" onSubmit={go}>
          <div className="col-md-5"><label className="form-label small fw-semibold">Locality, city or keyword</label>
            <input className="form-control" placeholder="Salt Lake, Park Street..." value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} /></div>
          <div className="col-6 col-md-2"><label className="form-label small fw-semibold">Bedrooms</label>
            <select className="form-select" value={f.bedrooms} onChange={(e) => setF({ ...f, bedrooms: e.target.value })}>
              <option value="">Any</option><option value="0">Studio</option><option value="1">1 BHK</option><option value="2">2 BHK</option><option value="3">3 BHK</option><option value="4">4+ BHK</option></select></div>
          <div className="col-6 col-md-3"><label className="form-label small fw-semibold">Max rent (₹/month)</label>
            <input type="number" min="0" className="form-control" placeholder="30000" value={f.maxPrice} onChange={(e) => setF({ ...f, maxPrice: e.target.value })} /></div>
          <div className="col-md-2 d-grid"><button className="btn btn-primary">Search</button></div>
        </form>

        <section className="py-5">
          <div className="d-flex justify-content-between align-items-end mb-3">
            <h2 className="h4 mb-0">Recently added apartments</h2><Link to="/apartments">See all</Link>
          </div>
          <Async state={featured} empty={!list.length && <Empty title="No listings yet" hint="Approved apartments will show up here." />}>
            <div className="row g-3">{list.map((a) => <div key={a.id} className="col-md-6 col-lg-4"><ApartmentCard apt={a} /></div>)}</div>
          </Async>
        </section>

        <section className="row g-3 pb-5">
          {[["Tenants", "Search by price, BHK and furnishing, save favourites, book and pay, then raise complaints if something breaks."],
            ["Property owners", "List apartments with photos and documents, set availability, approve requests and respond to complaints."],
            ["Administrators", "Approve listings, verify documents, manage accounts and watch bookings, payments and complaints."]].map(([t, d]) => (
            <div className="col-md-4" key={t}><div className="panel h-100"><h5>{t}</h5><p className="text-muted mb-0">{d}</p></div></div>
          ))}
        </section>
      </div>
      <footer className="py-4 text-center text-muted small border-top">SmartStay – academic mini-project. Payments are simulated.</footer>
    </>
  );
}
