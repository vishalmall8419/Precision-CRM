import { STATUS_BADGE } from '../../services/utils';
export default function StatusBadge({ status }) { return <span className={`badge ${STATUS_BADGE[status] || 'badge-soft-info'}`}>{status}</span>; }
