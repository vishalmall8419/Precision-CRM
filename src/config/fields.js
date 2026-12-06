import { UNITS, CATEGORIES, VENDOR_KINDS, SEGMENTS, MACHINE_TYPES } from './constants';
const BASE = [{ key: 'name', label: 'Name', required: true }, { key: 'phone', label: 'Phone' }, { key: 'email', label: 'Email' }, { key: 'gstin', label: 'GSTIN' }, { key: 'address', label: 'Address' }];
export const VENDOR_FIELDS = [...BASE, { key: 'kind', label: 'Vendor type', options: VENDOR_KINDS }];
export const CUSTOMER_FIELDS = [...BASE, { key: 'segment', label: 'Customer type', options: SEGMENTS }];
export const PRODUCT_FIELDS = [
  { key: 'name', label: 'Product name', required: true }, { key: 'sku', label: 'SKU / Code' },
  { key: 'category', label: 'Category', options: CATEGORIES, required: true }, { key: 'unit', label: 'Unit', options: UNITS, required: true },
  { key: 'purchaseRate', label: 'Purchase rate', type: 'number' }, { key: 'saleRate', label: 'Sale rate (scrap: scrap rate)', type: 'number' },
  { key: 'reorderLevel', label: 'Low-stock alert level', type: 'number' },
];
export const MACHINE_FIELDS = [{ key: 'name', label: 'Machine name', required: true }, { key: 'type', label: 'Type', options: MACHINE_TYPES }, { key: 'note', label: 'Note' }];
export const IMPORT_TARGETS = {
  vendors: { label: 'Vendors', fields: VENDOR_FIELDS }, customers: { label: 'Customers', fields: CUSTOMER_FIELDS }, products: { label: 'Products', fields: PRODUCT_FIELDS },
};
