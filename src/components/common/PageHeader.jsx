import { Link } from 'react-router-dom';
import ExportMenu from './ExportMenu';

export default function PageHeader({ title, count, crumbs = [], exportRows, exportName, actions }) {
  return (
    <div className="d-flex align-items-center justify-content-between gap-2 mb-4 flex-wrap">
      <div>
        <h4 className="mb-1">{title}{count != null && <span className="badge badge-soft-primary ms-2">{count}</span>}</h4>
        <nav aria-label="breadcrumb">
          <ol className="breadcrumb mb-0 p-0">
            <li className="breadcrumb-item"><Link to="/">Home</Link></li>
            {crumbs.map((c) => <li key={c.label} className="breadcrumb-item">{c.to ? <Link to={c.to}>{c.label}</Link> : c.label}</li>)}
            <li className="breadcrumb-item active" aria-current="page">{title}</li>
          </ol>
        </nav>
      </div>
      <div className="gap-2 d-flex align-items-center flex-wrap">
        {exportRows && <ExportMenu rows={exportRows} name={exportName || title} />}
        {actions}
      </div>
    </div>
  );
}
