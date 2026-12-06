import { useEffect, useRef } from 'react';
import { Offcanvas } from 'bootstrap';

// Bootstrap offcanvas (same look as the template's offcanvas-large) controlled via `open`.
export default function Drawer({ open, onClose, title, children, footer }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current; const inst = Offcanvas.getOrCreateInstance(el);
    const hidden = () => onClose?.();
    el.addEventListener('hidden.bs.offcanvas', hidden);
    return () => { el.removeEventListener('hidden.bs.offcanvas', hidden); };
  }, [onClose]);
  useEffect(() => { const inst = Offcanvas.getOrCreateInstance(ref.current); open ? inst.show() : inst.hide(); }, [open]);
  return (
    <div className="offcanvas offcanvas-end offcanvas-large" tabIndex="-1" ref={ref}>
      <div className="offcanvas-header border-bottom justify-content-between">
        <h5 className="mb-0">{title}</h5>
        <button className="btn-close custom-btn-close border p-1 me-0 d-flex align-items-center justify-content-center rounded-circle" type="button" data-bs-dismiss="offcanvas"><i className="ti ti-x"></i></button>
      </div>
      <div className="offcanvas-body">{children}</div>
      {footer && <div className="offcanvas-footer border-top p-3 d-flex justify-content-end gap-2">{footer}</div>}
    </div>
  );
}
