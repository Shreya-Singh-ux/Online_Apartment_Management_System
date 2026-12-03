import { Link } from "react-router-dom";
import { useCompare } from "../context/AppContext";
import { useFetch, inr, label, assetUrl } from "../api";
import { Async, Empty } from "../components/ui";

export default function Compare() {
  const { ids, toggle, clear } = useCompare();
  const state = useFetch(ids.length >= 2 ? `/apartments/compare?ids=${ids.join(",")}` : null);
  const apts = state.data?.apartments || [];
  const rows = [
    ["Photo", (a) => a.images[0] ? <img src={assetUrl(a.images[0].url)} alt="" style={{ width: 160, borderRadius: 8 }} /> : "No photo"],
    ["Rent / month", (a) => inr(a.rent)], ["Security deposit", (a) => inr(a.deposit)], ["Maintenance", (a) => inr(a.maintenance)],
    ["Location", (a) => `${a.locality}, ${a.city}`], ["BHK", (a) => (a.bedrooms === 0 ? "Studio" : a.bedrooms)], ["Type", (a) => a.type],
    ["Furnishing", (a) => label(a.furnishing)], ["Amenities", (a) => (a.amenities.length ? a.amenities.join(", ") : "-")],
    ["Availability", (a) => (a.isAvailable ? "Available" : "Unavailable")],
  ];
  return (
    <div className="container py-4">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1 className="h4 mb-0">Compare apartments</h1>
        {ids.length > 0 && <button className="btn btn-sm btn-outline-secondary" onClick={clear}>Clear selection</button>}
      </div>
      {ids.length < 2 ? (
        <Empty title="Pick at least two apartments" hint={`You have selected ${ids.length}. Use the Compare button on listing cards (up to 3).`}><Link to="/apartments" className="btn btn-primary">Browse apartments</Link></Empty>
      ) : (
        <Async state={state}>
          <div className="panel p-0 table-responsive">
            <table className="table align-middle mb-0">
              <thead><tr><th />{apts.map((a) => (
                <th key={a.id}><Link to={`/apartments/${a.id}`}>{a.title}</Link><br /><button className="btn btn-link btn-sm p-0 text-danger" onClick={() => toggle(a.id)}>Remove</button></th>
              ))}</tr></thead>
              <tbody>{rows.map(([h, fn]) => <tr key={h}><th scope="row">{h}</th>{apts.map((a) => <td key={a.id}>{fn(a)}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </Async>
      )}
    </div>
  );
}
