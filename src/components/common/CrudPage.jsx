import { useState } from 'react';
import PageHeader from './PageHeader';
import DataTable from './DataTable';
import RowActions from './RowActions';
import Drawer from './Drawer';
import Field, { Input, Select } from './Field';
import { useStore } from '../../store/StoreContext';

// Generic master-data page (vendors, customers, products). fields: {key,label,type,options,required}
export default function CrudPage({ title, single, coll, fields, columns, extraRow, empty = {}, exportMap, rowActions, headerExtra, children }) {
  const store = useStore();
  const data = extraRow ? store.state[coll].map((r) => ({ ...r, ...extraRow(r, store) })) : store.state[coll];
  const [edit, setEdit] = useState(null);
  const save = async () => {
    if (fields.some((f) => f.required && !edit[f.key])) return alert('Please fill required fields.');
    if (await store.upsert(coll, edit)) setEdit(null);
  };
  const cols = [
    ...columns,
    { title: '', dataIndex: 'id', sorter: false, render: (_, r) => <RowActions actions={[
      ...(rowActions ? rowActions(r) : []),
      { label: 'Edit', icon: 'ti-edit', onClick: () => setEdit(store.state[coll].find((x) => x.id === r.id)) },
      { label: 'Delete', icon: 'ti-trash', danger: true, onClick: () => window.confirm(`Delete ${single}?`) && store.remove(coll, r.id) },
    ]} /> },
  ];
  return (
    <>
      <PageHeader title={title} count={data.length} exportRows={data.map(exportMap || ((r) => Object.fromEntries(fields.map((f) => [f.label, r[f.key]]))))} exportName={title}
        actions={<>{headerExtra}<button className="btn btn-primary" onClick={() => setEdit({ ...empty })}><i className="ti ti-square-rounded-plus-filled me-1"></i>Add {single}</button></>} />
      <DataTable columns={cols} data={data} />
      {children}
      <Drawer open={!!edit} onClose={() => setEdit(null)} title={`${edit?.id ? 'Edit' : 'Add'} ${single}`}
        footer={<><button className="btn btn-light" onClick={() => setEdit(null)}>Cancel</button><button className="btn btn-primary" onClick={save}>Save</button></>}>
        {edit && <div className="row">{fields.map((f) => (
          <Field key={f.key} label={f.label} required={f.required}>
            {f.options ? <Select value={edit[f.key] || ''} options={f.options} onChange={(e) => setEdit({ ...edit, [f.key]: e.target.value })} />
              : <Input type={f.type || 'text'} value={edit[f.key] ?? ''} onChange={(e) => setEdit({ ...edit, [f.key]: e.target.value })} />}
          </Field>))}</div>}
      </Drawer>
    </>
  );
}
