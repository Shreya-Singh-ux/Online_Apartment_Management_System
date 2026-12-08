import { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api, errMsg, assetUrl } from "../../api";
import { useToast } from "../../context/AppContext";
import { LocationPicker } from "../../components/Maps";
import { Field, Loader, PageHead } from "../../components/ui";

const AMENITIES = ["Parking", "Lift", "Power backup", "Security", "Wi-Fi", "Air conditioning", "Gym", "Swimming pool", "Garden", "Water supply"];
const BLANK = { title: "", description: "", address: "", locality: "", city: "Kolkata", latitude: "", longitude: "", rent: "", deposit: "", maintenance: "0", type: "Apartment", bedrooms: "2", furnishing: "SEMI_FURNISHED", amenities: [] };

// FR-10 / FR-17: add or edit a listing, choose location on the map
export default function ApartmentForm() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const [f, setF] = useState(BLANK);
  const [files, setFiles] = useState([]);
  const [existing, setExisting] = useState([]);
  const [loading, setLoading] = useState(!!id);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!id) return;
    api.get(`/apartments/${id}`).then((r) => { const a = r.data.apartment; setF({ ...BLANK, ...a, maintenance: String(a.maintenance) }); setExisting(a.images); })
      .catch((e) => setErr(errMsg(e))).finally(() => setLoading(false));
  }, [id]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const toggleAm = (a) => setF({ ...f, amenities: f.amenities.includes(a) ? f.amenities.filter((x) => x !== a) : [...f.amenities, a] });
  const removeImage = async (imgId) => {
    try { await api.delete(`/apartments/${id}/images/${imgId}`); setExisting(existing.filter((i) => i.id !== imgId)); } catch (e) { toast(errMsg(e), "error"); }
  };

  const submit = async (e) => {
    e.preventDefault(); setErr("");
    if (f.latitude === "" || f.longitude === "") return setErr("Click the map to set the approximate location");
    if (files.length + existing.length > 6) return setErr("You can have at most 6 photos");
    const fd = new FormData();
    ["title", "description", "address", "locality", "city", "latitude", "longitude", "rent", "deposit", "maintenance", "type", "bedrooms", "furnishing"].forEach((k) => fd.append(k, f[k]));
    fd.append("amenities", f.amenities.join(","));
    files.forEach((file) => fd.append("images", file));
    setBusy(true);
    try {
      const r = id ? await api.put(`/apartments/${id}`, fd) : await api.post("/apartments", fd);
      toast(r.data.message); nav("/owner/apartments");
    } catch (e2) { setErr(errMsg(e2)); } finally { setBusy(false); }
  };

  if (loading) return <Loader />;
  return (
    <>
      <PageHead title={id ? "Edit apartment" : "Add apartment"} />
      {err && <div className="alert alert-danger">{err}</div>}
      <form className="row g-3" onSubmit={submit}>
        <div className="col-lg-7"><div className="panel">
          <h5>Basic details</h5>
          <Field label="Title"><input className="form-control" required minLength={5} value={f.title} onChange={set("title")} /></Field>
          <Field label="Description (20+ characters)"><textarea className="form-control" rows={4} required minLength={20} value={f.description} onChange={set("description")} /></Field>
          <Field label="Street address"><input className="form-control" required minLength={5} value={f.address} onChange={set("address")} /></Field>
          <div className="row"><div className="col"><Field label="Locality"><input className="form-control" required value={f.locality} onChange={set("locality")} /></Field></div>
            <div className="col"><Field label="City"><input className="form-control" required value={f.city} onChange={set("city")} /></Field></div></div>
          <div className="row">
            <div className="col-md-4"><Field label="Type"><select className="form-select" value={f.type} onChange={set("type")}>{["Apartment", "Studio", "Villa", "Penthouse", "Independent Floor", "Duplex", "Service Apartment"].map((t) => <option key={t}>{t}</option>)}</select></Field></div>
            <div className="col-md-4"><Field label="Bedrooms (0 = studio)"><input type="number" min="0" max="10" className="form-control" required value={f.bedrooms} onChange={set("bedrooms")} /></Field></div>
            <div className="col-md-4"><Field label="Furnishing"><select className="form-select" value={f.furnishing} onChange={set("furnishing")}><option value="FURNISHED">Furnished</option><option value="SEMI_FURNISHED">Semi-furnished</option><option value="UNFURNISHED">Unfurnished</option></select></Field></div>
          </div>
          <h5 className="mt-2">Charges (₹)</h5>
          <div className="row">
            <div className="col"><Field label="Monthly rent"><input type="number" min="500" className="form-control" required value={f.rent} onChange={set("rent")} /></Field></div>
            <div className="col"><Field label="Security deposit"><input type="number" min="0" className="form-control" required value={f.deposit} onChange={set("deposit")} /></Field></div>
            <div className="col"><Field label="Maintenance"><input type="number" min="0" className="form-control" required value={f.maintenance} onChange={set("maintenance")} /></Field></div>
          </div>
          <h5>Amenities</h5>
          <div className="mb-3">{AMENITIES.map((a) => (
            <div className="form-check form-check-inline" key={a}><input className="form-check-input" type="checkbox" id={a} checked={f.amenities.includes(a)} onChange={() => toggleAm(a)} /><label className="form-check-label" htmlFor={a}>{a}</label></div>
          ))}</div>
        </div></div>
        <div className="col-lg-5">
          <div className="panel mb-3">
            <h5>Approximate location</h5>
            <p className="small text-muted">Click the map to place the marker. Only an approximate point is needed.</p>
            <LocationPicker lat={Number(f.latitude)} lng={Number(f.longitude)} onPick={(lat, lng) => setF((s) => ({ ...s, latitude: lat, longitude: lng }))} />
            <div className="small mt-2">{f.latitude !== "" ? `Selected: ${f.latitude}, ${f.longitude}` : "No location selected yet"}</div>
          </div>
          <div className="panel">
            <h5>Photos</h5>
            {existing.length > 0 && <div className="d-flex gap-2 flex-wrap mb-2">{existing.map((im) => (
              <div key={im.id} className="text-center"><img src={assetUrl(im.url)} alt="" className="gallery-thumb" /><br /><button type="button" className="btn btn-link btn-sm text-danger p-0" onClick={() => removeImage(im.id)}>Remove</button></div>
            ))}</div>}
            <input type="file" multiple accept=".jpg,.jpeg,.png,.webp" className="form-control" onChange={(e) => setFiles([...e.target.files])} />
            <div className="small text-muted mt-1">Up to 6 photos in total. JPG, PNG or WebP, 5 MB each. {files.length > 0 && `${files.length} new selected.`}</div>
          </div>
          <button className="btn btn-primary w-100 mt-3" disabled={busy}>{busy ? "Saving..." : id ? "Save and resubmit for approval" : "Submit for approval"}</button>
          <div className="small text-muted mt-2">New and edited listings are reviewed by an administrator before they appear in search.</div>
        </div>
      </form>
    </>
  );
}
