import { useState } from "react";
import { label } from "../api";

export const Loader = ({ text = "Loading..." }) => (
  <div className="text-center py-5 text-muted"><div className="spinner-border spinner-border-sm me-2" role="status" />{text}</div>
);

export const Empty = ({ title, hint, children }) => (
  <div className="text-center py-5 px-3 panel">
    <h5 className="mb-1">{title}</h5>
    {hint && <p className="text-muted mb-3">{hint}</p>}
    {children}
  </div>
);

export const ErrorBox = ({ message, onRetry }) => (
  <div className="alert alert-danger d-flex justify-content-between align-items-center">
    <span>{message}</span>
    {onRetry && <button className="btn btn-sm btn-outline-danger" onClick={onRetry}>Try again</button>}
  </div>
);

const COLORS = {
  PENDING: "warning text-dark", APPROVED: "success", VERIFIED: "success", RESOLVED: "success", SUCCESS: "success", COMPLETED: "info text-dark",
  REJECTED: "danger", FAILED: "danger", CANCELLED: "secondary", REFUNDED: "secondary", OPEN: "danger", IN_PROGRESS: "primary",
};
export const Badge = ({ s }) => <span className={`badge text-bg-${COLORS[s] || "secondary"}`}>{label(s)}</span>;

// Handles loading/error/empty in one place for list pages
export function Async({ state, empty, children }) {
  if (state.loading) return <Loader />;
  if (state.error) return <ErrorBox message={state.error} onRetry={state.reload} />;
  return empty ? empty : children;
}

export const Table = ({ cols, rows, empty = "Nothing here yet" }) =>
  !rows?.length ? <Empty title={empty} /> : (
    <div className="panel p-0 table-responsive">
      <table className="table align-middle mb-0">
        <thead><tr>{cols.map((c) => <th key={c.h}>{c.h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={r.id ?? i}>{cols.map((c) => <td key={c.h}>{c.cell(r)}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );

export const PageHead = ({ title, children }) => (
  <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
    <h2 className="h4 mb-0">{title}</h2><div>{children}</div>
  </div>
);

export const Modal = ({ title, onClose, children, wide }) => (
  <>
    <div className="modal d-block" tabIndex="-1" role="dialog" aria-modal="true" onClick={onClose}>
      <div className={`modal-dialog modal-dialog-scrollable ${wide ? "modal-lg" : ""}`} onClick={(e) => e.stopPropagation()}>
        <div className="modal-content">
          <div className="modal-header"><h5 className="modal-title">{title}</h5><button className="btn-close" aria-label="Close" onClick={onClose} /></div>
          <div className="modal-body">{children}</div>
        </div>
      </div>
    </div>
    <div className="modal-backdrop show" />
  </>
);

// Button that disables itself while an async action runs
export function ActionButton({ onClick, children, className = "btn btn-primary btn-sm", ...rest }) {
  const [busy, setBusy] = useState(false);
  return (
    <button className={className} disabled={busy} {...rest} onClick={async () => { setBusy(true); try { await onClick(); } finally { setBusy(false); } }}>
      {busy ? <span className="spinner-border spinner-border-sm" /> : children}
    </button>
  );
}

export const Field = ({ label: l, error, children }) => (
  <div className="mb-3"><label className="form-label fw-semibold">{l}</label>{children}{error && <div className="text-danger small mt-1">{error}</div>}</div>
);
