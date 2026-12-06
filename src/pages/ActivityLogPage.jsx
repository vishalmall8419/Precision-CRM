import { useEffect, useState } from 'react';
import PageHeader from '../components/common/PageHeader';
import DataTable from '../components/common/DataTable';
import { api } from '../services/api';

// Security audit trail: who changed what, from which IP, and every login attempt.
export default function ActivityLogPage() {
  const [rows, setRows] = useState([]);
  useEffect(() => { api.get('/auth/audit?limit=300').then((r) => setRows((r || []).map((x) => ({ ...x, id: x._id })))).catch(() => {}); }, []);
  return (
    <>
      <PageHeader title="Activity Log" count={rows.length} exportName="ActivityLog" exportRows={rows.map((r) => ({ Time: r.at, User: r.name, Role: r.role, Method: r.method, Path: r.path, Status: r.status, Note: r.note, IP: r.ip }))} />
      <DataTable data={rows} selectable={false} columns={[
        { title: 'Time', dataIndex: 'at', render: (v) => new Date(v).toLocaleString() }, { title: 'User', dataIndex: 'name' }, { title: 'Role', dataIndex: 'role' },
        { title: 'Action', dataIndex: 'path', render: (v, r) => <span><span className="badge badge-soft-info me-1">{r.method}</span>{v}</span> },
        { title: 'Result', dataIndex: 'status', render: (v, r) => <span className={`badge ${v >= 400 ? 'badge-soft-danger' : 'badge-soft-success'}`}>{r.note || v}</span> }, { title: 'IP', dataIndex: 'ip' },
      ]} />
    </>
  );
}
