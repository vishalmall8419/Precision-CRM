export default function Field({ label, required, col = 'col-md-6', children }) {
  return (
    <div className={col}>
      <div className="mb-3">
        <label className="form-label">{label}{required && <span className="text-danger ms-1">*</span>}</label>
        {children}
      </div>
    </div>
  );
}
export const Input = (p) => <input className="form-control" {...p} />;
export const Select = ({ options, placeholder = 'Select', ...p }) => (
  <select className="form-select" {...p}>
    {placeholder && <option value="">{placeholder}</option>}
    {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
  </select>
);
