import { Outlet } from 'react-router-dom';
import Header from './Header';
import Sidebar from './Sidebar';
import Footer from './Footer';
import ThemeSettings from './ThemeSettings';
import { useStore } from '../../store/StoreContext';

export default function MainLayout() {
  const { loading } = useStore();
  return (
    <div className="main-wrapper">
      <Header />
      <Sidebar />
      <div className="page-wrapper">
        <div className="content pb-0">{loading ? <div className="p-5 text-center">Loading data…</div> : <Outlet />}</div>
        <Footer />
      </div>
      <div className="sidebar-contact"><div className="toggle-theme" data-bs-toggle="offcanvas" data-bs-target="#theme-settings-offcanvas"><i className="ti ti-settings"></i></div></div>
      <ThemeSettings />
    </div>
  );
}
