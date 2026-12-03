import { Link } from "react-router-dom";
import { assetUrl, inr, label } from "../api";
import { useAuth, useCompare, useToast } from "../context/AppContext";

export const Thumb = ({ apt, className = "thumb" }) =>
  apt.images?.[0] ? <img className={className} src={assetUrl(apt.images[0].url)} alt={apt.title} loading="lazy" /> : <div className="thumb-empty">No photo yet</div>;

export default function ApartmentCard({ apt, onWishlist, wished }) {
  const { user } = useAuth();
  const { ids, toggle } = useCompare();
  const toast = useToast();
  const inCompare = ids.includes(apt.id);

  return (
    <div className="card-apt">
      <Link to={`/apartments/${apt.id}`}><Thumb apt={apt} /></Link>
      <div className="p-3 d-flex flex-column flex-grow-1">
        <div className="d-flex justify-content-between align-items-start">
          <div className="price">{inr(apt.rent)}<small className="text-muted fw-normal"> /month</small></div>
          <span className={`badge text-bg-${apt.isAvailable ? "success" : "secondary"}`}>{apt.isAvailable ? "Available" : "Unavailable"}</span>
        </div>
        <Link to={`/apartments/${apt.id}`} className="fw-semibold text-decoration-none text-dark mt-1">{apt.title}</Link>
        <div className="text-muted small">{apt.locality}, {apt.city}{apt.distanceKm != null && ` · ${apt.distanceKm} km away`}</div>
        <div className="mt-2">
          <span className="chip">{apt.bedrooms === 0 ? "Studio" : `${apt.bedrooms} BHK`}</span>
          <span className="chip">{label(apt.furnishing)}</span>
          <span className="chip">{apt.type}</span>
        </div>
        <div className="mt-auto pt-2 d-flex gap-2">
          <button className={`btn btn-sm ${inCompare ? "btn-primary" : "btn-outline-primary"}`} onClick={() => { const e = toggle(apt.id); if (e) toast(e, "error"); }}>
            {inCompare ? "In compare" : "Compare"}
          </button>
          {user?.role === "TENANT" && onWishlist && (
            <button className={`btn btn-sm ${wished ? "btn-amber" : "btn-outline-secondary"}`} onClick={() => onWishlist(apt.id, wished)}>{wished ? "Saved" : "Save"}</button>
          )}
        </div>
      </div>
    </div>
  );
}
