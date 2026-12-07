import { NavLink } from 'react-router-dom';
import { MENU } from '../../config/menu';
import { useAuth } from '../../auth/AuthContext';

export default function Sidebar() {
  const { role } = useAuth();
  const closeMobile = () => document.body.classList.remove('slide-nav');
  return (
    <div className="sidebar" id="sidebar">
      <div className="sidebar-logo">
        <div>
          <NavLink to="/" className="logo logo-normal" onClick={closeMobile}><img alt="Logo" src="/img/c3883ad585.svg" /></NavLink>
          <NavLink to="/" className="logo-small" onClick={closeMobile}><img alt="Logo" src="/img/logo-small.svg" /></NavLink>
          <NavLink to="/" className="dark-logo" onClick={closeMobile}><img alt="Logo" src="/img/logo-dark.svg" /></NavLink>
        </div>
        <button className="sidenav-toggle-btn btn border-0 p-0 active" id="toggle_btn" onClick={() => document.body.classList.toggle('mini-sidebar')}>
          <i className="ti ti-arrow-bar-to-left"></i>
        </button>
        <button type="button" className="sidebar-close btn border-0 p-1" aria-label="Close menu" onClick={closeMobile}><i className="ti ti-x"></i></button>
      </div>
      <div className="sidebar-inner">
        <div className="sidebar-menu" id="sidebar-menu">
          <ul>
            {MENU.map((sec) => {
              const items = sec.items.filter((i) => !i.roles || !role || i.roles.includes(role));
              if (!items.length) return null;
              return [
                <li className="menu-title" key={sec.title}><span>{sec.title}</span></li>,
                <li key={sec.title + '-l'}>
                  <ul>
                    {items.map((i) => (
                      <li className="submenu" key={i.to}>
                        <NavLink to={i.to} end={i.to === '/'} onClick={closeMobile} className={({ isActive }) => (isActive ? 'active' : '')}>
                          <i className={`ti ${i.icon}`}></i><span>{i.label}</span>
                        </NavLink>
                      </li>
                    ))}
                  </ul>
                </li>,
              ];
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}
