export const ROLES = { ADMIN: 'admin', SUPER_ADMIN: 'super_admin' };
export const ROLE_LABEL = { admin: 'Admin', super_admin: 'Super Admin' };
export const UNITS = ['kg', 'pcs', 'ltr', 'mtr', 'set', 'box'].map((u) => ({ value: u, label: u }));
export const PAY_MODES = ['Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Card'];
export const CURRENCY = '₹';
// product categories of the valve business
export const CATEGORIES = [
  { value: 'raw', label: 'Raw material (brass, iron ore)' }, { value: 'consumable', label: 'Consumable (lubricant, oil)' },
  { value: 'component', label: 'Small part (nut, rubber, seal)' }, { value: 'semi', label: 'Semi-finished (machined body)' },
  { value: 'finished', label: 'Finished product (valve)' }, { value: 'scrap', label: 'Scrap / by-product' },
];
export const CAT_LABEL = { raw: 'Raw material', consumable: 'Consumable', component: 'Small part', semi: 'Semi-finished', finished: 'Finished', scrap: 'Scrap' };
export const CAT_BADGE = { raw: 'badge-soft-primary', consumable: 'badge-soft-info', component: 'badge-soft-secondary', semi: 'badge-soft-warning', finished: 'badge-soft-success', scrap: 'badge-soft-danger' };
export const PROCESSES = { machining: 'Machining (CNC / BMC)', plating: 'Plating', assembly: 'Assembly / Fitting', other: 'Other' };
export const PROCESS_LABEL = { ...PROCESSES, rework: 'Rework (rejected goods)' };
export const PROCESS_ICON = { machining: 'ti-settings', plating: 'ti-brush', assembly: 'ti-puzzle', rework: 'ti-refresh', other: 'ti-tool' };
export const VENDOR_KINDS = [{ value: 'material', label: 'Material supplier' }, { value: 'jobwork', label: 'Job work (machining)' }, { value: 'plating', label: 'Plating' }, { value: 'trading', label: 'Ready valves (trading)' }, { value: 'other', label: 'Other' }];
export const SEGMENTS = [{ value: 'retailer', label: 'Retailer' }, { value: 'wholesaler', label: 'Wholesaler' }, { value: 'company', label: 'Company' }, { value: 'dealer', label: 'Dealer' }, { value: 'scrap', label: 'Scrap dealer' }, { value: 'other', label: 'Other' }];
export const MACHINE_TYPES = ['CNC', 'BMC', 'VMC', 'Lathe', 'Other'].map((m) => ({ value: m, label: m }));
