import { Outlet } from 'react-router-dom';
import Header from './Header';
import Sidebar from './Sidebar';
import Footer from './Footer';
import { useStore } from '../../store/StoreContext';

export default function MainLayout() {
  const { loading } = useStore();
  return (
    <div className="main-wrapper">
      <Header />
      <Sidebar />
      <div className="sidebar-overlay" onClick={() => document.body.classList.remove('slide-nav')} />
      <div className="page-wrapper">
        <div className="content pb-0">{loading ? <div className="p-5 text-center">Loading data…</div> : <Outlet />}</div>
        <Footer />
      </div>
    </div>
  );
}
