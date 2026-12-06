import { exportCSV, exportExcel, copyForSheets } from '../../services/importExport';

export default function ExportMenu({ rows, name }) {
  const go = (fn) => (e) => { e.preventDefault(); fn(); };
  return (
    <div className="dropdown">
      <a className="dropdown-toggle btn btn-outline-light px-2 shadow" data-bs-toggle="dropdown" href="#" onClick={(e) => e.preventDefault()}><i className="ti ti-package-export me-2"></i>Export</a>
      <div className="dropdown-menu dropdown-menu-end">
        <ul>
          <li><a href="#" className="dropdown-item" onClick={go(() => exportExcel(rows, name))}><i className="ti ti-file-type-xls me-1"></i>Excel</a></li>
          <li><a href="#" className="dropdown-item" onClick={go(() => exportCSV(rows, name))}><i className="ti ti-file-type-csv me-1"></i>CSV</a></li>
          <li><a href="#" className="dropdown-item" onClick={go(async () => { await copyForSheets(rows); alert('Copied! Paste in Google Sheets (Ctrl+V).'); })}><i className="ti ti-brand-google-drive me-1"></i>Google Sheets (copy)</a></li>
        </ul>
      </div>
    </div>
  );
}
