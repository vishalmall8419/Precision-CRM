// One config drives both Purchase and Sale flows => same components reused.
export const KIND = {
  purchase: { coll: 'purchases', listKey: 'purchases', partyColl: 'vendors', partyLabel: 'Vendor', title: 'Purchases', single: 'Purchase', path: '/purchases', partyPath: '/vendors', rateKey: 'purchaseRate', dueLabel: 'To Pay', paidLabel: 'Paid', payVerb: 'Pay' },
  sale: { coll: 'sales', listKey: 'sales', partyColl: 'customers', partyLabel: 'Customer', title: 'Sales', single: 'Sale', path: '/sales', partyPath: '/customers', rateKey: 'saleRate', dueLabel: 'To Receive', paidLabel: 'Received', payVerb: 'Receive' },
};
export const WORKORDER_KIND = { partyLabel: 'Vendor', paidLabel: 'Paid', dueLabel: 'To Pay', payVerb: 'Pay' };
export const PARTY = {
  vendor: { coll: 'vendors', title: 'Vendors', single: 'Vendor', path: '/vendors', kind: 'purchase' },
  customer: { coll: 'customers', title: 'Customers', single: 'Customer', path: '/customers', kind: 'sale' },
};
