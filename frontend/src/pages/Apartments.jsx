import { useEffect, useState, useCallback, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { api, errMsg } from "../api";
import { useAuth, useToast } from "../context/AppContext";
import ApartmentCard from "../components/ApartmentCard";
import { MapView } from "../components/Maps";
import { Loader, Empty, ErrorBox } from "../components/ui";

const EMPTY = { q: "", locality: "", minPrice: "", maxPrice: "", type: "", bedrooms: "", furnishing: "", available: "", sort: "newest", lat: "", lng: "", radius: "", near: "", nearMaxKm: "3" };

const NEARBY_OPTS = [
  ["metro", "Metro station"],
  ["hospital", "Hospital"],
  ["market", "Market / Mall"],
  ["hub", "IT Hub / University"],
];

export default function Apartments() {
  const [params] = useSearchParams();
  const initial = Object.fromEntries(params);
  const initialView = initial.view === "map" ? "map" : "list";
  delete initial.view;
  const [f, setF] = useState({ ...EMPTY, ...initial });
  const [state, setState] = useState({ loading: true, error: "", apartments: [] });
  const [view, setView] = useState(initialView);
  const [activeId, setActiveId] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const cardRefs = useRef({});
  const [wish, setWish] = useState([]);
  const { user } = useAuth();
  const toast = useToast();

  const search = useCallback(async (filters) => {
    setState((s) => ({ ...s, loading: true, error: "" }));
    try {
      const q = new URLSearchParams(Object.entries(filters).filter(([, v]) => v !== ""));
      const r = await api.get("/apartments?" + q.toString());
      setState({ loading: false, error: "", apartments: r.data.apartments });
    } catch (e) { setState({ loading: false, error: errMsg(e), apartments: [] }); }
  }, []);

  useEffect(() => { search(f); /* first load uses any query from the landing page */ }, []); // eslint-disable-line
  useEffect(() => {
    if (user?.role === "TENANT") api.get("/wishlist").then((r) => setWish(r.data.items.map((i) => i.apartmentId))).catch(() => {});
  }, [user]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const nearList = f.near ? f.near.split(",").filter(Boolean) : [];
  const toggleNear = (cat) => {
    const next = nearList.includes(cat) ? nearList.filter((x) => x !== cat) : [...nearList, cat];
    setF({ ...f, near: next.join(",") });
  };
  const reset = () => { setF(EMPTY); search(EMPTY); };
  const searchArea = (lat, lng, radius) => {
    const n = { ...f, lat, lng, radius };
    setF(n);
    search(n);
  };
  const clearArea = () => {
    const n = { ...f, lat: "", lng: "", radius: "" };
    setF(n);
    search(n);
  };
  const selectFromMap = (id) => {
    setSelectedId(id);
    cardRefs.current[id]?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };
  const toggleWish = async (id, wished) => {
    try {
      if (wished) { await api.delete(`/wishlist/${id}`); setWish(wish.filter((w) => w !== id)); toast("Removed from wishlist"); }
      else { await api.post(`/wishlist/${id}`); setWish([...wish, id]); toast("Saved to wishlist"); }
    } catch (e) { toast(errMsg(e), "error"); }
  };

  return (
    <div className="container py-4">
      <div className="row g-4">
        <div className="col-lg-3">
          <form className="panel position-sticky" style={{ top: 18 }} onSubmit={(e) => { e.preventDefault(); search(f); }}>
            <h5 className="mb-3">Filters</h5>
            <input className="form-control mb-2" placeholder="Keyword (title, area, city)" value={f.q} onChange={set("q")} />
            <input className="form-control mb-2" placeholder="Locality" value={f.locality} onChange={set("locality")} />
            <div className="d-flex gap-2 mb-2">
              <input type="number" min="0" className="form-control" placeholder="Min ₹" value={f.minPrice} onChange={set("minPrice")} />
              <input type="number" min="0" className="form-control" placeholder="Max ₹" value={f.maxPrice} onChange={set("maxPrice")} />
            </div>
            <select className="form-select mb-2" value={f.type} onChange={set("type")}>
              <option value="">Any type</option>{["Apartment", "Studio", "Villa", "Penthouse", "Independent Floor", "Duplex", "Service Apartment"].map((t) => <option key={t}>{t}</option>)}
            </select>
            <select className="form-select mb-2" value={f.bedrooms} onChange={set("bedrooms")}>
              <option value="">Any bedrooms</option><option value="0">Studio</option><option value="1">1 BHK</option><option value="2">2 BHK</option><option value="3">3 BHK</option><option value="4">4+ BHK</option>
            </select>
            <select className="form-select mb-2" value={f.furnishing} onChange={set("furnishing")}>
              <option value="">Any furnishing</option><option value="FURNISHED">Furnished</option><option value="SEMI_FURNISHED">Semi-furnished</option><option value="UNFURNISHED">Unfurnished</option>
            </select>
            <select className="form-select mb-2" value={f.available} onChange={set("available")}>
              <option value="">Any availability</option><option value="true">Available now</option><option value="false">Unavailable</option>
            </select>
            <select className="form-select mb-3" value={f.sort} onChange={set("sort")}>
              <option value="newest">Newest first</option><option value="rent_asc">Rent: low to high</option><option value="rent_desc">Rent: high to low</option><option value="rating_desc">Highest rated</option>
            </select>
            <div className="border-top pt-3 mb-3">
              <div className="small fw-semibold mb-2">Nearby essentials</div>
              {NEARBY_OPTS.map(([cat, lbl]) => (
                <div className="form-check form-check-sm mb-1" key={cat}>
                  <input className="form-check-input" type="checkbox" id={`near-${cat}`} checked={nearList.includes(cat)} onChange={() => toggleNear(cat)} />
                  <label className="form-check-label small" htmlFor={`near-${cat}`}>{lbl}</label>
                </div>
              ))}
              <select className="form-select form-select-sm mt-2" value={f.nearMaxKm} onChange={set("nearMaxKm")} disabled={!nearList.length}>
                {[1, 2, 3, 5].map((km) => <option key={km} value={km}>Within {km} km</option>)}
              </select>
            </div>
            <div className="border-top pt-3 mb-3">
              <button type="button" className="btn btn-outline-primary btn-sm w-100 mb-2" onClick={() => {
                if (!navigator.geolocation) return toast("Your browser does not support location", "error");
                navigator.geolocation.getCurrentPosition(
                  (p) => searchArea(p.coords.latitude.toFixed(5), p.coords.longitude.toFixed(5), f.radius || "10"),
                  () => toast("Location permission was denied", "error")
                );
              }}>Use my location</button>
              <select className="form-select form-select-sm" value={f.radius} onChange={set("radius")} disabled={!f.lat}>
                <option value="">Radius</option>{[2, 5, 10, 25, 50].map((r) => <option key={r} value={r}>Within {r} km</option>)}
              </select>
              {f.lat && <div className="d-flex justify-content-between align-items-center small text-muted mt-1"><span>Near {f.lat}, {f.lng}</span><button type="button" className="btn btn-link btn-sm p-0" onClick={clearArea}>Clear</button></div>}
            </div>
            <button className="btn btn-primary w-100 mb-2">Apply filters</button>
            <button type="button" className="btn btn-link w-100" onClick={reset}>Clear all</button>
          </form>
        </div>
        <div className="col-lg-9">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h1 className="h4 mb-0">{state.loading ? "Searching..." : `${state.apartments.length} apartment${state.apartments.length === 1 ? "" : "s"} found`}</h1>
            <div className="btn-group btn-group-sm shadow-sm">
              {[["list", "List"], ["split", "Split"], ["map", "Map"]].map(([k, lbl]) => (
                <button key={k} type="button" className={`btn px-3 ${view === k ? "btn-primary" : "btn-outline-primary bg-white"}`} onClick={() => setView(k)}>{lbl}</button>
              ))}
            </div>
          </div>
          {state.loading ? <Loader text="Searching apartments..." /> : state.error ? <ErrorBox message={state.error} onRetry={() => search(f)} /> :
            !state.apartments.length ? <Empty title="No apartments found" hint="Try widening the price range or clearing some filters."><button className="btn btn-primary" onClick={reset}>Clear filters</button></Empty> :
            view === "map" ? (
              <MapView apartments={state.apartments} searchCenter={f.lat && f.lng ? [Number(f.lat), Number(f.lng)] : null} radiusKm={f.radius ? Number(f.radius) : null} onSearchArea={searchArea} />
            ) : view === "split" ? (
              <div className="row g-3">
                <div className="col-xl-6 split-list">
                  <div className="row g-3">{state.apartments.map((a) => (
                    <div
                      className="col-md-6 col-xl-12"
                      key={a.id}
                      ref={(el) => { cardRefs.current[a.id] = el; }}
                      onMouseEnter={() => setActiveId(a.id)}
                      onMouseLeave={() => setActiveId(null)}
                    >
                      <ApartmentCard apt={a} wished={wish.includes(a.id)} onWishlist={toggleWish} selected={selectedId === a.id} onSelect={setSelectedId} />
                    </div>
                  ))}</div>
                </div>
                <div className="col-xl-6">
                  <div className="position-sticky" style={{ top: 18 }}>
                    <MapView apartments={state.apartments} searchCenter={f.lat && f.lng ? [Number(f.lat), Number(f.lng)] : null} radiusKm={f.radius ? Number(f.radius) : null} activeId={activeId} selectedId={selectedId} onSelect={selectFromMap} onSearchArea={searchArea} height={580} />
                  </div>
                </div>
              </div>
            ) : (
            <div className="row g-3">{state.apartments.map((a) => (
              <div className="col-md-6 col-xl-4" key={a.id}><ApartmentCard apt={a} wished={wish.includes(a.id)} onWishlist={toggleWish} /></div>
            ))}</div>)}
        </div>
      </div>
    </div>
  );
}
