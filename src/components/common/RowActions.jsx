export default function RowActions({ actions }) {
  return (
    <div className="dropdown table-action">
      <a className="action-icon btn btn-xs shadow btn-icon btn-outline-light" data-bs-toggle="dropdown" href="#" onClick={(e) => e.preventDefault()}><i className="ti ti-dots-vertical"></i></a>
      <div className="dropdown-menu dropdown-menu-right">
        {actions.map((a) => <a key={a.label} className={`dropdown-item ${a.danger ? 'text-danger' : ''}`} href="#" onClick={(e) => { e.preventDefault(); a.onClick(); }}><i className={`ti ${a.icon} me-1`}></i>{a.label}</a>)}
      </div>
    </div>
  );
}
