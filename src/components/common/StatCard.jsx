export default function StatCard({ icon, color = 'primary', label, value, sub, className = 'col-xl-3 col-md-6 d-flex' }) {
  return (
    <div className={className}>
      <div className="card mb-0 flex-fill">
        <div className="card-body">
          <div className="d-flex align-items-center gap-2 mb-3">
            <div className={`avatar bg-${color}-subtle text-${color} border border-${color} fs-24`}><i className={`ti ${icon}`}></i></div>
            <p className="mb-0 fs-13 fw-medium text-dark">{label}</p>
          </div>
          <div className="border rounded p-3">
            <h2 className={`mb-2 text-${color}`}>{value}</h2>
            <p className="fs-13 fw-medium mb-0">{sub}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
