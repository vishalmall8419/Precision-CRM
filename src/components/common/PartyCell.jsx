import { Link } from 'react-router-dom';
export default function PartyCell({ party, to }) {
  if (!party) return <span className="text-muted">—</span>;
  return (
    <h6 className="d-flex align-items-center fs-14 fw-medium mb-0">
      <span className="avatar avatar-sm border rounded-circle me-2 bg-primary-subtle text-primary justify-content-center">{party.name[0]}</span>
      {to ? <Link to={to}>{party.name}</Link> : party.name}
    </h6>
  );
}
