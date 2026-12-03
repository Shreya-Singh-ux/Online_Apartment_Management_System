import { MapContainer, TileLayer, Marker, Popup, useMapEvents, useMap } from "react-leaflet";
import L from "leaflet";
import { useEffect } from "react";
import { Link } from "react-router-dom";
import { inr } from "../api";
import icon from "leaflet/dist/images/marker-icon.png";
import icon2x from "leaflet/dist/images/marker-icon-2x.png";
import shadow from "leaflet/dist/images/marker-shadow.png";

// Vite does not resolve Leaflet's default marker images on its own
L.Icon.Default.mergeOptions({ iconUrl: icon, iconRetinaUrl: icon2x, shadowUrl: shadow });

const DEFAULT_CENTER = [22.5726, 88.3639]; // Kolkata

function FitBounds({ points }) {
  const map = useMap();
  useEffect(() => {
    if (points.length > 1) map.fitBounds(points, { padding: [40, 40] });
    else if (points.length === 1) map.setView(points[0], 14);
  }, [points, map]);
  return null;
}

// FR-17: apartments on a map using their stored coordinates
export function MapView({ apartments, single }) {
  const points = apartments.map((a) => [a.latitude, a.longitude]);
  return (
    <div className="map-box">
      <MapContainer center={points[0] || DEFAULT_CENTER} zoom={12} style={{ height: "100%" }} scrollWheelZoom={!single}>
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <FitBounds points={points} />
        {apartments.map((a) => (
          <Marker key={a.id} position={[a.latitude, a.longitude]}>
            <Popup>
              <strong>{a.title}</strong><br />{inr(a.rent)}/month · {a.bedrooms === 0 ? "Studio" : `${a.bedrooms} BHK`}<br />{a.locality}<br />
              {!single && <Link to={`/apartments/${a.id}`}>View details</Link>}
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}

function ClickHandler({ onPick }) {
  useMapEvents({ click: (e) => onPick(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6))) });
  return null;
}

// Owners click the map to choose the apartment's approximate location
export function LocationPicker({ lat, lng, onPick }) {
  const has = Number.isFinite(lat) && Number.isFinite(lng);
  return (
    <div className="map-box" style={{ height: 320 }}>
      <MapContainer center={has ? [lat, lng] : DEFAULT_CENTER} zoom={has ? 15 : 12} style={{ height: "100%" }}>
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <ClickHandler onPick={onPick} />
        {has && <Marker position={[lat, lng]} />}
      </MapContainer>
    </div>
  );
}
