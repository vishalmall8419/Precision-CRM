import { Link } from 'react-router-dom';
import CrudPage from '../components/common/CrudPage';
import { PARTY } from '../config/kinds';
import { VENDOR_FIELDS, CUSTOMER_FIELDS } from '../config/fields';
import { VENDOR_KINDS, SEGMENTS } from '../config/constants';
import { money } from '../services/utils';

// Vendors and Customers share this page.
export default function PartiesPage({ type }) {
  const p = PARTY[type]; const isVendor = type === 'vendor'; const bills = isVendor ? 'purchases' : 'sales';
  const tag = (isVendor ? VENDOR_KINDS : SEGMENTS);
  return (
    <CrudPage title={p.title} single={p.single} coll={p.coll} fields={isVendor ? VENDOR_FIELDS : CUSTOMER_FIELDS} empty={isVendor ? { kind: 'material' } : { segment: 'retailer' }}
      extraRow={(r, s) => { const b = s[bills].filter((x) => x.partyId === r.id); const wo = isVendor ? s.workOrders.filter((w) => w.vendorId === r.id) : []; return { total: b.reduce((a, x) => a + x.total, 0) + wo.reduce((a, x) => a + x.charge, 0), due: b.reduce((a, x) => a + x.due, 0) + wo.reduce((a, x) => a + x.due, 0) }; }}
      columns={[
        { title: 'Name', dataIndex: 'name', render: (v, r) => <Link className="title-name" to={`${p.path}/${r.id}`}>{v}</Link> },
        { title: isVendor ? 'Type' : 'Segment', dataIndex: isVendor ? 'kind' : 'segment', render: (v) => <span className="badge badge-soft-info">{tag.find((t) => t.value === v)?.label || v || '—'}</span> },
        { title: 'Phone', dataIndex: 'phone' }, { title: 'Address', dataIndex: 'address' },
        { title: 'Total business', dataIndex: 'total', sorter: (a, b) => a.total - b.total, render: money },
        { title: isVendor ? 'We owe' : 'They owe', dataIndex: 'due', sorter: (a, b) => a.due - b.due, render: (v) => <span className={v > 0 ? 'text-danger' : ''}>{money(v)}</span> },
      ]} />
  );
}
