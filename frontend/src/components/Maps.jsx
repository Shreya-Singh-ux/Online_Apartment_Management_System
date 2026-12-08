import { MapContainer, TileLayer, Marker, Popup, Circle, useMapEvents, useMap } from "react-leaflet";
import L from "leaflet";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { assetUrl, inr } from "../api";
import { distanceKm, nearestLandmarks } from "../lib/landmarks";
import icon from "leaflet/dist/images/marker-icon.png";
import icon2x from "leaflet/dist/images/marker-icon-2x.png";
import shadow from "leaflet/dist/images/marker-shadow.png";

// Vite does not resolve Leaflet's default marker images on its own
L.Icon.Default.mergeOptions({ iconUrl: icon, iconRetinaUrl: icon2x, shadowUrl: shadow });

const DEFAULT_CENTER = [22.5726, 88.3639]; // Kolkata

const LOCALITIES = [
  ["Salt Lake Sector 1", 22.5911, 88.404],
  ["Salt Lake Sector 2", 22.595, 88.418],
  ["Salt Lake Sector 3", 22.5765, 88.406],
  ["Salt Lake Sector 4", 22.563, 88.4165],
  ["Salt Lake Sector 5", 22.5785, 88.4315],
  ["New Town", 22.5958, 88.478],
  ["Park Street", 22.5535, 88.352],
  ["Ballygunge", 22.527, 88.365],
  ["Alipore", 22.5326, 88.3324],
  ["Bhowanipore", 22.5364, 88.3489],
  ["Tollygunge", 22.4989, 88.3453],
  ["Jadavpur", 22.4986, 88.3714],
  ["Kasba", 22.5152, 88.3932],
  ["Rajarhat", 22.6194, 88.4812],
  ["Behala", 22.498, 88.319],
  ["Garia", 22.465, 88.386],
  ["Dum Dum", 22.6228, 88.4244],
  ["Howrah", 22.5958, 88.2636],
];

const shortPrice = (n) => (n >= 100000 ? `₹${(n / 100000).toFixed(1).replace(/\.0$/, "")}L` : n >= 1000 ? `₹${Math.round(n / 1000)}k` : `₹${n}`);

const priceIcon = (apt, featured = false) =>
  L.divIcon({
    className: "",
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    popupAnchor: [0, -34],
    html: `<div class="map-price-pin${featured ? " featured" : ""}${apt.isAvailable ? "" : " off"}">${shortPrice(apt.rent)}</div>`,
  });

const userPinIcon = L.divIcon({
  className: "",
  iconSize: [0, 0],
  iconAnchor: [0, 0],
  popupAnchor: [0, -10],
  html: `<div class="map-user-pin"></div>`,
});

const poiPinIcon = (category, badge) =>
  L.divIcon({
    className: "",
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    popupAnchor: [0, -12],
    html: `<div class="map-poi-pin ${category}">${badge}</div>`,
  });

const POI_META = {
  metro: { label: "Metro", badge: "M" },
  hospital: { label: "Hospital", badge: "+" },
  market: { label: "Market / Mall", badge: "S" },
  hub: { label: "IT Hub / Campus", badge: "H" },
};

function FitBounds({ points, mapRef, skipRef }) {
  const map = useMap();
  useEffect(() => {
    if (mapRef) mapRef.current = map;
    if (skipRef) skipRef.current = true;
    if (points.length > 1) map.fitBounds(points, { padding: [45, 45] });
    else if (points.length === 1) map.setView(points[0], 14);
    const t = setTimeout(() => { if (skipRef) skipRef.current = false; }, 450);
    return () => clearTimeout(t);
  }, [points, map, mapRef, skipRef]);
  return null;
}

function MoveWatcher({ enabled, skipRef, onMoved }) {
  useMapEvents({
    moveend: () => { if (enabled && !skipRef.current) onMoved(); },
    zoomend: () => { if (enabled && !skipRef.current) onMoved(); },
  });
  return null;
}

// FR-17: apartments on a map using their stored coordinates
export function MapView({ apartments, single, searchCenter, radiusKm, activeId, selectedId, onSelect, onSearchArea, height }) {
  const mapRef = useRef(null);
  const skipRef = useRef(true);
  const [moved, setMoved] = useState(false);

  useEffect(() => {
    if (single || !selectedId || !mapRef.current) return;
    const apt = apartments.find((a) => a.id === selectedId);
    if (!apt) return;
    skipRef.current = true;
    mapRef.current.panTo([apt.latitude, apt.longitude], { animate: true });
    const t = setTimeout(() => { skipRef.current = false; }, 450);
    return () => clearTimeout(t);
  }, [selectedId, apartments, single]);

  const singleApt = single && apartments[0];
  const nearbyPois = useMemo(() => {
    if (!singleApt) return [];
    if (singleApt.proximity) {
      return Object.values(singleApt.proximity).filter(Boolean);
    }
    return nearestLandmarks(singleApt.latitude, singleApt.longitude, 3).map((t) => ({ ...t, category: "metro" }));
  }, [singleApt]);

  const points = useMemo(() => {
    const pts = apartments.map((a) => [a.latitude, a.longitude]);
    if (searchCenter) pts.push(searchCenter);
    if (singleApt && nearbyPois.length) {
      nearbyPois.filter((t) => t.distanceKm <= 4).forEach((t) => pts.push([t.lat, t.lng]));
    }
    return pts;
  }, [apartments, searchCenter, singleApt, nearbyPois]);

  const recenter = () => {
    const map = mapRef.current;
    if (!map) return;
    skipRef.current = true;
    setMoved(false);
    if (points.length > 1) map.fitBounds(points, { padding: [45, 45] });
    else if (points.length === 1) map.setView(points[0], 14);
    setTimeout(() => { skipRef.current = false; }, 450);
  };

  const searchThisArea = () => {
    const map = mapRef.current;
    if (!map || !onSearchArea) return;
    const c = map.getCenter();
    const ne = map.getBounds().getNorthEast();
    const r = Math.min(50, Math.max(2, Math.round(distanceKm(c.lat, c.lng, ne.lat, ne.lng))));
    setMoved(false);
    onSearchArea(c.lat.toFixed(5), c.lng.toFixed(5), String(r));
  };

  return (
    <div>
      <div className="map-wrap">
        {!single && moved && onSearchArea && (
          <div className="map-search-area-btn">
            <button type="button" className="btn btn-dark btn-sm rounded-pill px-3 shadow" onClick={searchThisArea}>
              Search this area
            </button>
          </div>
        )}
        <div className="map-ctrl-bar">
          {!single && <span className="map-badge">{apartments.length} listing{apartments.length === 1 ? "" : "s"}</span>}
          {single && singleApt && <span className="map-badge">{singleApt.locality}, {singleApt.city}</span>}
          <button type="button" className="btn btn-light btn-sm border shadow-sm" onClick={recenter}>Recenter</button>
        </div>
        <div className="map-box" style={single ? { height: 360 } : height ? { height } : undefined}>
          <MapContainer center={points[0] || DEFAULT_CENTER} zoom={single ? 15 : 12} style={{ height: "100%" }} scrollWheelZoom={!single}>
            <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
            <FitBounds points={points} mapRef={mapRef} skipRef={skipRef} />
            <MoveWatcher enabled={!single && !!onSearchArea} skipRef={skipRef} onMoved={() => setMoved(true)} />

            {single && singleApt && (
              <Circle center={[singleApt.latitude, singleApt.longitude]} radius={450} pathOptions={{ color: "#0e7c86", fillColor: "#0e7c86", fillOpacity: 0.1, weight: 1.5, dashArray: "5 5" }} />
            )}
            {searchCenter && radiusKm && (
              <Circle center={searchCenter} radius={radiusKm * 1000} pathOptions={{ color: "#0e7c86", fillColor: "#0e7c86", fillOpacity: 0.08, weight: 1.5 }} />
            )}
            {searchCenter && (
              <Marker position={searchCenter} icon={userPinIcon}>
                <Popup><strong>Search center</strong>{radiusKm ? <><br />Within {radiusKm} km</> : null}</Popup>
              </Marker>
            )}

            {nearbyPois.map((p) => {
              const meta = POI_META[p.category] || POI_META.metro;
              return (
                <Marker key={`${p.category}-${p.name}`} position={[p.lat, p.lng]} icon={poiPinIcon(p.category, meta.badge)}>
                  <Popup><strong>{p.name}</strong><br />{meta.label}{p.detail ? ` · ${p.detail}` : ""}<br />{p.distanceKm} km away</Popup>
                </Marker>
              );
            })}

            {apartments.map((a) => {
              const highlighted = single || activeId === a.id || selectedId === a.id;
              return (
              <Marker
                key={a.id}
                position={[a.latitude, a.longitude]}
                icon={priceIcon(a, highlighted)}
                zIndexOffset={highlighted ? 900 : 0}
                eventHandlers={onSelect ? { click: () => onSelect(a.id) } : undefined}
              >
                <Popup>
                  <div className="map-popup">
                    {!single && a.images?.[0]?.url && <img src={assetUrl(a.images[0].url)} alt={a.title} className="map-popup-img" />}
                    <strong>{a.title}</strong><br />
                    <span className="fw-semibold">{inr(a.rent)}/month</span> · {a.bedrooms === 0 ? "Studio" : `${a.bedrooms} BHK`}
                    {a.ratingAvg != null && <> · ★ {a.ratingAvg}</>}<br />
                    <span className="text-muted">{single ? `${a.address}, ${a.locality}` : `${a.locality}${a.distanceKm != null ? ` · ${a.distanceKm} km away` : ""}`}</span>
                    {!single && <div className="mt-1"><Link to={`/apartments/${a.id}`} className="fw-semibold">View details &rarr;</Link></div>}
                  </div>
                </Popup>
              </Marker>
              );
            })}
          </MapContainer>
        </div>
      </div>
      {singleApt && (
        <div className="mt-2">
          {nearbyPois.length > 0 && (
            <div className="d-flex flex-wrap gap-2 mb-2">
              {nearbyPois.map((p) => {
                const meta = POI_META[p.category] || POI_META.metro;
                return <span key={`${p.category}-${p.name}`} className="transit-chip"><strong>{meta.badge}</strong> {p.name} · {p.distanceKm} km</span>;
              })}
            </div>
          )}
          <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 small text-muted">
            <span>Approximate neighborhood shown (~450 m) · {singleApt.latitude.toFixed(4)}, {singleApt.longitude.toFixed(4)}</span>
            <a className="btn btn-sm btn-outline-primary rounded-pill px-3" href={`https://www.google.com/maps/search/?api=1&query=${singleApt.latitude},${singleApt.longitude}`} target="_blank" rel="noreferrer">Open in Google Maps &rarr;</a>
          </div>
        </div>
      )}
    </div>
  );
}

function ClickHandler({ onPick }) {
  useMapEvents({ click: (e) => onPick(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6))) });
  return null;
}

function PanToPoint({ lat, lng, has }) {
  const map = useMap();
  useEffect(() => {
    if (has) map.panTo([lat, lng]);
  }, [lat, lng, has, map]);
  return null;
}

// Owners click or drag the marker on the map to choose the apartment's approximate location
export function LocationPicker({ lat, lng, onPick }) {
  const [locErr, setLocErr] = useState("");
  const has = Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0);

  const jumpLocality = (e) => {
    const found = LOCALITIES.find(([name]) => name === e.target.value);
    if (found) { setLocErr(""); onPick(found[1], found[2]); }
  };

  const useCurrent = () => {
    setLocErr("");
    if (!navigator.geolocation) return setLocErr("Geolocation is not supported by your browser.");
    navigator.geolocation.getCurrentPosition(
      (p) => onPick(Number(p.coords.latitude.toFixed(6)), Number(p.coords.longitude.toFixed(6))),
      () => setLocErr("Location permission was denied.")
    );
  };

  return (
    <div>
      <div className="d-flex gap-2 mb-2">
        <select className="form-select form-select-sm" defaultValue="" onChange={jumpLocality} aria-label="Jump to locality">
          <option value="">Jump to locality...</option>
          {LOCALITIES.map(([name]) => <option key={name} value={name}>{name}</option>)}
        </select>
        <button type="button" className="btn btn-outline-primary btn-sm text-nowrap" onClick={useCurrent}>Use my location</button>
      </div>
      {locErr && <div className="small text-danger mb-2">{locErr}</div>}
      <div className="map-box" style={{ height: 320 }}>
        <MapContainer center={has ? [lat, lng] : DEFAULT_CENTER} zoom={has ? 15 : 12} style={{ height: "100%" }}>
          <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          <ClickHandler onPick={onPick} />
          <PanToPoint lat={lat} lng={lng} has={has} />
          {has && (
            <Marker
              position={[lat, lng]}
              draggable
              eventHandlers={{
                dragend: (e) => {
                  const p = e.target.getLatLng();
                  onPick(Number(p.lat.toFixed(6)), Number(p.lng.toFixed(6)));
                },
              }}
            />
          )}
        </MapContainer>
      </div>
      <div className="small text-muted mt-1">Click anywhere on the map or drag the pin to fine-tune.</div>
    </div>
  );
}
