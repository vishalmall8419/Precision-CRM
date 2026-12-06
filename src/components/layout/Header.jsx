import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import GlobalSearch from './GlobalSearch';
import { ROLE_LABEL } from '../../config/constants';

export default function Header() {
  const { user, logout } = useAuth();
  const [dark, setDark] = useState(false);
  const setTheme = (d) => { setDark(d); document.documentElement.setAttribute('data-bs-theme', d ? 'dark' : 'light'); };
  const fullscreen = (e) => { e.preventDefault(); document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); };
  return (
    <header className="navbar-header">
      <div className="page-container topbar-menu">
        <div className="d-flex align-items-center gap-2">
          <Link className="logo" to="/"><img alt="Logo" src="/img/c3883ad585.svg" /></Link>
          <a id="mobile_btn" className="mobile-btn" href="#sidebar" onClick={(e) => { e.preventDefault(); document.body.classList.toggle('slide-nav'); }}><i className="ti ti-menu-2"></i></a>
          <button className="sidenav-toggle-btn btn border-0 p-0" id="toggle_btn2" onClick={() => document.body.classList.toggle('mini-sidebar')}><i className="ti ti-arrow-bar-to-right"></i></button>
          <GlobalSearch />
        </div>
        <div className="d-flex align-items-center">
          <div className="header-item"><div className="dropdown me-2"><a className="btn topbar-link btnFullscreen" href="#" onClick={fullscreen}><i className="ti ti-maximize"></i></a></div></div>
          <div className="header-item d-none d-sm-flex me-2">
            <a id="dark-mode-toggle" className={`topbar-link btn btn-icon header-togglebtn ${dark ? 'activate' : ''}`} href="#" onClick={(e) => { e.preventDefault(); setTheme(false); }} style={{ display: dark ? 'inline-flex' : 'none' }}><i className="ti ti-sun fs-16"></i></a>
            <a id="light-mode-toggle" className={`topbar-link btn btn-icon header-togglebtn ${!dark ? 'activate' : ''}`} href="#" onClick={(e) => { e.preventDefault(); setTheme(true); }} style={{ display: dark ? 'none' : 'inline-flex' }}><i className="ti ti-moon fs-16"></i></a>
          </div>
          <div className="header-item d-none d-sm-flex"><div className="dropdown me-2"><Link className="btn topbar-link topbar-warning-link" to="/"><i className="ti ti-chart-pie"></i></Link></div></div>
          <div className="header-line"></div>
          <div className="dropdown profile-dropdown d-flex align-items-center justify-content-center">
            <a className="topbar-link dropdown-toggle drop-arrow-none position-relative" data-bs-toggle="dropdown" data-bs-offset="0,22" href="#" onClick={(e) => e.preventDefault()}>
              <img alt="user-image" className="rounded-1 d-flex" src="/img/7c9a54ec09.webp" width="38" />
              <span className="online text-success"><i className="ti ti-circle-filled d-flex bg-white rounded-circle border border-1 border-white"></i></span>
            </a>
            <div className="dropdown-menu dropdown-menu-end dropdown-menu-md p-2">
              <div className="px-2 py-1 border-bottom mb-1">
                <h6 className="mb-0 fs-14">{user?.name}</h6>
                <span className="badge badge-soft-primary mt-1">{ROLE_LABEL[user?.role]}</span>
              </div>
              <a className="dropdown-item d-flex align-items-center" href="#" onClick={(e) => { e.preventDefault(); logout(); }}><i className="ti ti-logout me-2"></i>Logout</a>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
