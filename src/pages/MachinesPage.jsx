import CrudPage from '../components/common/CrudPage';
import { MACHINE_FIELDS } from '../config/fields';
export default function MachinesPage() {
  return <CrudPage title="Machines" single="Machine" coll="machines" fields={MACHINE_FIELDS} empty={{ type: 'CNC' }}
    columns={[{ title: 'Machine', dataIndex: 'name' }, { title: 'Type', dataIndex: 'type', render: (t) => <span className="badge badge-soft-info">{t}</span> }, { title: 'Note', dataIndex: 'note' }]} />;
}
