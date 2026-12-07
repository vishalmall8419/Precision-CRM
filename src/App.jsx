import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { RequireAuth } from './auth/AuthContext';
import MainLayout from './components/layout/MainLayout';
import LoginPage, { ForgotPasswordPage, ResetPasswordPage } from './pages/LoginPage';
const RejectionsPage = lazy(() => import('./pages/RejectionsPage'));
const MaterialTreePage = lazy(() => import('./pages/MaterialTreePage'));
const ActivityLogPage = lazy(() => import('./pages/ActivityLogPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const BillsPage = lazy(() => import('./pages/BillsPage'));
const BillFormPage = lazy(() => import('./pages/BillFormPage'));
const PartiesPage = lazy(() => import('./pages/PartiesPage'));
const PartyDetailPage = lazy(() => import('./pages/PartyDetailPage'));
const ProductsPage = lazy(() => import('./pages/ProductsPage'));
const InventoryPage = lazy(() => import('./pages/InventoryPage'));
const PaymentsPage = lazy(() => import('./pages/PaymentsPage'));
const InvoicesPage = lazy(() => import('./pages/InvoicesPage'));
const InvoiceViewPage = lazy(() => import('./pages/InvoiceViewPage'));
const ImportExportPage = lazy(() => import('./pages/ImportExportPage'));
const AIPage = lazy(() => import('./pages/AIPage'));
const WorkOrdersPage = lazy(() => import('./pages/WorkOrdersPage'));
const WorkOrderFormPage = lazy(() => import('./pages/WorkOrderFormPage'));
const MachinesPage = lazy(() => import('./pages/MachinesPage'));

export default function App() {
  return (
    <Suspense fallback={<div className="p-5 text-center text-muted">Loading…</div>}>
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route element={<RequireAuth><MainLayout /></RequireAuth>}>
        <Route index element={<DashboardPage />} />
        <Route path="purchases" element={<BillsPage kind="purchase" />} />
        <Route path="purchases/:id" element={<BillFormPage kind="purchase" />} />
        <Route path="sales" element={<BillsPage kind="sale" />} />
        <Route path="sales/:id" element={<BillFormPage kind="sale" />} />
        <Route path="vendors" element={<PartiesPage type="vendor" />} />
        <Route path="vendors/:id" element={<PartyDetailPage type="vendor" />} />
        <Route path="customers" element={<PartiesPage type="customer" />} />
        <Route path="customers/:id" element={<PartyDetailPage type="customer" />} />
        <Route path="products" element={<ProductsPage />} />
        <Route path="inventory" element={<InventoryPage />} />
        <Route path="payments" element={<PaymentsPage />} />
        <Route path="invoices" element={<InvoicesPage />} />
        <Route path="invoices/:id" element={<InvoiceViewPage />} />
        <Route path="import-export" element={<ImportExportPage />} />
        <Route path="ai" element={<AIPage />} />
        <Route path="production" element={<WorkOrdersPage />} />
        <Route path="production/new" element={<WorkOrderFormPage />} />
        <Route path="machines" element={<MachinesPage />} />
        <Route path="rejections" element={<RejectionsPage />} />
        <Route path="material-tree" element={<MaterialTreePage />} />
        <Route path="activity" element={<ActivityLogPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
    </Suspense>
  );
}
