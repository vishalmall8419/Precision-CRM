import { ROLES } from './constants';
const ALL = [ROLES.ADMIN, ROLES.SUPER_ADMIN];
// One menu for both roles. Use `roles` per item to hide/show later.
export const MENU = [
  { title: 'Main Menu', items: [{ label: 'Dashboard', icon: 'ti-dashboard', to: '/', roles: ALL }] },
  { title: 'Purchase', items: [
    { label: 'Purchases', icon: 'ti-shopping-cart', to: '/purchases', roles: ALL },
    { label: 'Vendors', icon: 'ti-truck-delivery', to: '/vendors', roles: ALL },
  ] },
  { title: 'Production', items: [
    { label: 'Work Orders', icon: 'ti-settings', to: '/production', roles: ALL },
    { label: 'Machines', icon: 'ti-tool', to: '/machines', roles: ALL },
  ] },
  { title: 'Stock', items: [
    { label: 'Inventory', icon: 'ti-box', to: '/inventory', roles: ALL },
    { label: 'Products', icon: 'ti-packages', to: '/products', roles: ALL },
  ] },
  { title: 'Sales', items: [
    { label: 'Sales', icon: 'ti-receipt', to: '/sales', roles: ALL },
    { label: 'Customers', icon: 'ti-users', to: '/customers', roles: ALL },
    { label: 'Invoices', icon: 'ti-file-invoice', to: '/invoices', roles: ALL },
    { label: 'Payments', icon: 'ti-report-money', to: '/payments', roles: ALL },
    { label: 'Rejected / Returns', icon: 'ti-arrow-back-up', to: '/rejections', roles: ALL },
  ] },
  { title: 'Insights', items: [
    { label: 'Material Tree', icon: 'ti-binary-tree', to: '/material-tree', roles: ALL },
    { label: 'Activity Log', icon: 'ti-history', to: '/activity', roles: ALL },
  ] },
  { title: 'Tools', items: [
    { label: 'Smart Import', icon: 'ti-file-import', to: '/import-export', roles: ALL },
    { label: 'AI Assistant', icon: 'ti-message-chatbot', to: '/ai', roles: ALL },
  ] },
];
