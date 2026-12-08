import { Link } from "react-router-dom";
import { assetUrl, inr, label } from "../api";
import { useAuth, useCompare, useToast } from "../context/AppContext";

export const Thumb = ({ apt, className = "thumb" }) =>
  apt.images?.[0] ? <img className={className} src={assetUrl(apt.images[0].url)} alt={apt.title} loading="lazy" /> : <div className="thumb-empty">No photo yet</div>;

export default function ApartmentCard({ apt, onWishlist, wished, selected, onSelect }) {
  const { user } = useAuth();
  const { ids, toggle } = useCompare();
  const toast = useToast();
  const inCompare = ids.includes(apt.id);

  const handleCardClick = (e) => {
    if (!onSelect) return;
    if (e.target.closest("a, button")) return;
    onSelect(apt.id);
  };

  return (
    <div className={`card-apt${selected ? " selected" : ""}`} onClick={handleCardClick} style={onSelect ? { cursor: "pointer" } : undefined}>
      <Link to={`/apartments/${apt.id}`} className="card-thumb-wrap">
        <Thumb apt={apt} />
        <span className={`card-status-pill ${apt.isAvailable ? "on" : "off"}`}>{apt.isAvailable ? "Available" : "Unavailable"}</span>
      </Link>
      <div className="p-3 d-flex flex-column flex-grow-1">
        <div className="d-flex justify-content-between align-items-center gap-2">
          <div className="price">{inr(apt.rent)}<small className="text-muted fw-normal fs-6"> /month</small></div>
          {apt.ratingCount > 0 && <span className="rating-pill">&#9733; {apt.ratingAvg} ({apt.ratingCount})</span>}
        </div>
        <Link to={`/apartments/${apt.id}`} className="fw-semibold text-decoration-none text-dark mt-1">{apt.title}</Link>
        <div className="text-muted small">{apt.locality}, {apt.city}{apt.distanceKm != null && ` · ${apt.distanceKm} km away`}</div>
        <div className="mt-2">
          <span className="chip">{apt.bedrooms === 0 ? "Studio" : `${apt.bedrooms} BHK`}</span>
          <span className="chip">{label(apt.furnishing)}</span>
          <span className="chip">{apt.type}</span>
        </div>
        {apt.proximity && (
          <div className="prox-mini">
            Metro {apt.proximity.metro?.distanceKm} km · Hospital {apt.proximity.hospital?.distanceKm} km · Market {apt.proximity.market?.distanceKm} km
          </div>
        )}
        <div className="mt-auto pt-2 d-flex gap-2 flex-wrap">
          <button className={`btn btn-sm ${inCompare ? "btn-primary" : "btn-outline-primary"}`} onClick={() => { const e = toggle(apt.id); if (e) toast(e, "error"); }}>
            {inCompare ? "In compare" : "Compare"}
          </button>
          {user?.role === "TENANT" && onWishlist && (
            <button className={`btn btn-sm ${wished ? "btn-amber" : "btn-outline-secondary"}`} onClick={() => onWishlist(apt.id, wished)}>{wished ? "Saved" : "Save"}</button>
          )}
          {onSelect && (
            <button type="button" className={`btn btn-sm ms-auto ${selected ? "btn-dark" : "btn-outline-secondary"}`} onClick={() => onSelect(apt.id)}>
              {selected ? "Selected" : "On map"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
