import { useState } from 'react';
import { Select } from 'antd';
import Drawer from './Drawer';
import Field, { Input, Select as FormSelect } from './Field';
import { VENDOR_FIELDS, CUSTOMER_FIELDS } from '../../config/fields';
import { useStore } from '../../store/StoreContext';

// Searchable Vendor/Customer selector with inline right-side Drawer to create a new party and auto-select it.
export default function PartySelect({ coll = 'vendors', label = 'Vendor', value, onChange }) {
  const { state, upsert } = useStore();
  const list = state[coll] || [];
  const fields = coll === 'customers' ? CUSTOMER_FIELDS : VENDOR_FIELDS;

  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({});

  const openDrawer = (prefillName = '') => {
    setForm({ name: prefillName.trim(), ...(coll === 'vendors' ? { kind: 'material' } : { segment: 'other' }) });
    setOpen(true);
  };

  const saveParty = async (e) => {
    e.preventDefault();
    if (!String(form.name || '').trim()) return alert(`${label} name is required`);
    setSaving(true);
    try {
      const created = await upsert(coll, form);
      if (created?.id) {
        onChange(created.id);
        setSearch('');
        setOpen(false);
      }
    } finally {
      setSaving(false);
    }
  };

  const options = list.map((p) => ({
    value: p.id,
    label: p.phone ? `${p.name} (${p.phone})` : p.name,
  }));

  const createBtn = (text) => (
    <button
      type="button"
      className="btn btn-sm btn-soft-primary w-100 text-start"
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => openDrawer(search)}
    >
      <i className="ti ti-plus me-1"></i>{text}
    </button>
  );

  return (
    <>
      <div className="d-flex gap-2 align-items-center">
        <Select
          showSearch
          allowClear
          className="flex-grow-1"
          style={{ height: 38, minWidth: 0 }}
          placeholder={`Search or select ${label.toLowerCase()}`}
          value={value || undefined}
          options={options}
          optionFilterProp="label"
          searchValue={search}
          onSearch={setSearch}
          onChange={(v) => onChange(v || '')}
          notFoundContent={
            <div className="p-2">
              <div className="text-muted fs-12 mb-2">No {label.toLowerCase()} found</div>
              {createBtn(search.trim() ? `Create "${search.trim()}"` : `Create ${label}`)}
            </div>
          }
          dropdownRender={(menu) => (
            <>
              {menu}
              <div className="border-top p-2">{createBtn(`Create ${label}`)}</div>
            </>
          )}
        />
        <button
          type="button"
          className="btn btn-outline-primary flex-shrink-0"
          style={{ height: 38 }}
          title={`Create ${label}`}
          onClick={() => openDrawer(search)}
        >
          <i className="ti ti-plus me-1"></i>Create {label}
        </button>
      </div>

      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title={`New ${label}`}
        footer={
          <>
            <button type="button" className="btn btn-light" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" form="quick-party-form" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving…' : `Save ${label}`}
            </button>
          </>
        }
      >
        <form id="quick-party-form" onSubmit={saveParty}>
          <div className="row">
            {fields.map((fld) => (
              <Field key={fld.key} label={fld.label} required={fld.required}>
                {fld.options ? (
                  <FormSelect
                    value={form[fld.key] || ''}
                    options={fld.options}
                    onChange={(e) => setForm({ ...form, [fld.key]: e.target.value })}
                  />
                ) : (
                  <Input
                    type={fld.type || 'text'}
                    required={fld.required}
                    value={form[fld.key] || ''}
                    onChange={(e) => setForm({ ...form, [fld.key]: e.target.value })}
                  />
                )}
              </Field>
            ))}
          </div>
        </form>
      </Drawer>
    </>
  );
}
