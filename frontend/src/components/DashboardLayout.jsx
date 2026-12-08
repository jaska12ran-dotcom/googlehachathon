import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { MarketMateLogo, GeminiLogo, NavIcon } from './AppLogos';

const NAV = [
  {
    section: 'Overview',
    items: [
      { to: '/app/dashboard', icon: 'dashboard', label: 'Dashboard' },
      { to: '/app/analytics', icon: 'analytics', label: 'Sales & Analytics' },
    ],
  },
  {
    section: 'Sell',
    items: [
      { to: '/app/products', icon: 'products', label: 'Products' },
      { to: '/app/orders', icon: 'orders', label: 'Orders' },
      { to: '/app/bundles', icon: 'bundles', label: 'Combos & Bundles' },
      { to: '/app/storefront-link', icon: 'storefront', label: 'Storefront', external: true },
    ],
  },
  {
    section: 'Marketing',
    items: [
      { to: '/app/marketing', icon: 'marketing', label: 'AI Marketing Studio' },
      { to: '/app/campaigns', icon: 'campaigns', label: 'Campaign Planner' },
      { to: '/app/festivals', icon: 'festivals', label: 'Festival Calendar' },
      { to: '/app/competitors', icon: 'competitors', label: 'Competitor Intel' },
    ],
  },
  {
    section: 'Customers',
    items: [
      { to: '/app/customers', icon: 'customers', label: 'Customers' },
      { to: '/app/reviews', icon: 'reviews', label: 'Review Analyzer' },
      { to: '/app/loyalty', icon: 'loyalty', label: 'Loyalty & Referrals' },
    ],
  },
  {
    section: 'Business',
    items: [
      { to: '/app/pricing', icon: 'pricing', label: 'Pricing Assistant' },
      { to: '/app/business', icon: 'business', label: 'Business Profile' },
      { to: '/app/settings', icon: 'settings', label: 'Settings' },
    ],
  },
];

const TITLES = {
  '/app/dashboard': 'Dashboard',
  '/app/analytics': 'Sales & Analytics',
  '/app/products': 'Products',
  '/app/orders': 'Orders',
  '/app/bundles': 'Combos & Bundles',
  '/app/marketing': 'AI Marketing Studio',
  '/app/campaigns': 'Campaign Planner',
  '/app/festivals': 'Festival Calendar',
  '/app/competitors': 'Competitor Intel',
  '/app/customers': 'Customers',
  '/app/reviews': 'Review Analyzer',
  '/app/loyalty': 'Loyalty & Referrals',
  '/app/pricing': 'Pricing Assistant',
  '/app/business': 'Business Profile',
  '/app/settings': 'Settings',
};

export default function DashboardLayout() {
  const { user, profile, activeBusiness, businesses, selectBusiness, signOut, backendStatus } =
    useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  const handleSignOut = async () => {
    await signOut();
    toast.success('Signed out');
    navigate('/');
  };

  const storePath = activeBusiness ? `/store/${activeBusiness.id}` : null;

  const handleNav = (item) => {
    if (item.external) {
      if (storePath) {
        navigate(storePath);
      } else {
        toast.info('Create a business profile first to open your storefront.');
        navigate('/app/business');
      }
      return;
    }
    navigate(item.to);
  };

  const initials = (profile?.full_name || user?.email || '?')
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0].toUpperCase())
    .join('');

  const aiReady = backendStatus?.gemini_configured;

  return (
    <div className="app-shell">
      {open && <div className="sidebar-scrim" onClick={() => setOpen(false)} />}

      <aside className={`sidebar${open ? ' open' : ''}`}>
        <div className="sidebar__brand">
          <MarketMateLogo size={34} />
          <span>MarketMate AI</span>
        </div>

        <nav aria-label="Main navigation">
          {NAV.map((group) => (
            <div key={group.section}>
              <div className="sidebar__section">{group.section}</div>
              {group.items.map((item) =>
                item.external ? (
                  <button
                    key={item.label}
                    type="button"
                    className="nav-link"
                    style={{ width: '100%', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left', font: 'inherit' }}
                    onClick={() => handleNav(item)}
                  >
                    <span className="nav-link__icon" aria-hidden="true">
                      <NavIcon name={item.icon} size={18} />
                    </span>
                    {item.label}
                    <span aria-hidden="true" style={{ marginLeft: 'auto', fontSize: '0.72rem', opacity: 0.65 }}>↗</span>
                  </button>
                ) : (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
                  >
                    <span className="nav-link__icon" aria-hidden="true">
                      <NavIcon name={item.icon} size={18} />
                    </span>
                    {item.label}
                  </NavLink>
                )
              )}
            </div>
          ))}
        </nav>

        <div className="sidebar__footer">
          <button
            type="button"
            className="flex-center gap-1"
            onClick={() => navigate('/app/settings')}
            style={{
              width: '100%',
              background: 'none',
              border: 'none',
              padding: 0,
              color: 'inherit',
              font: 'inherit',
              cursor: 'pointer',
              textAlign: 'left',
            }}
          >
            <GeminiLogo size={18} />
            <span>
              {aiReady ? 'Gemini AI ready' : 'Configure GEMINI_API_KEY'}
            </span>
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <button
            type="button"
            className="btn btn--ghost btn--icon"
            onClick={() => setOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            style={{ display: 'none' }}
            data-menu-btn="1"
          >
            ☰
          </button>

          <h1 className="topbar__title">{TITLES[location.pathname] || 'MarketMate AI'}</h1>

          <div className="topbar__spacer" />

          {storePath && (
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => navigate(storePath)}
            >
              <NavIcon name="storefront" size={15} />
              <span>View Storefront</span>
            </button>
          )}

          {businesses.length > 1 && (
            <select
              className="select"
              style={{ width: 'auto', maxWidth: 230, padding: '0.45rem 2rem 0.45rem 0.7rem', fontSize: '0.85rem' }}
              value={activeBusiness?.id || ''}
              onChange={(e) => selectBusiness(e.target.value)}
              aria-label="Switch business"
            >
              {businesses.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}

          <div style={{ position: 'relative' }}>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              aria-haspopup="true"
            >
              <span className="avatar">{initials || '?'}</span>
              <span className="small" style={{ fontWeight: 600 }}>
                {(profile?.full_name || user?.email || '').split('@')[0]}
              </span>
              <span aria-hidden="true" className="tiny">▾</span>
            </button>

            {menuOpen && (
              <div
                className="card"
                style={{
                  position: 'absolute',
                  right: 0,
                  top: 'calc(100% + 8px)',
                  minWidth: 230,
                  padding: '0.6rem',
                  zIndex: 60,
                  boxShadow: 'var(--shadow-lg)',
                }}
              >
                <div style={{ padding: '0.4rem 0.6rem' }}>
                  <strong className="small">{profile?.full_name || 'Account'}</strong>
                  <div className="tiny muted">{user?.email}</div>
                </div>
                <hr className="divider" style={{ margin: '0.5rem 0' }} />
                <button
                  type="button"
                  className="nav-link"
                  style={{ width: '100%', color: 'var(--ink-700)', border: 'none', background: 'none', cursor: 'pointer', font: 'inherit', textAlign: 'left' }}
                  onClick={() => {
                    setMenuOpen(false);
                    navigate('/app/settings');
                  }}
                >
                  <span className="nav-link__icon"><NavIcon name="settings" size={16} /></span> Settings
                </button>
                <button
                  type="button"
                  className="nav-link"
                  style={{ width: '100%', color: 'var(--danger)', border: 'none', background: 'none', cursor: 'pointer', font: 'inherit', textAlign: 'left' }}
                  onClick={handleSignOut}
                >
                  <span className="nav-link__icon"><NavIcon name="signout" size={16} /></span> Sign out
                </button>
              </div>
            )}
          </div>
        </header>

        <main className="content">
          <div key={location.pathname} className="mm-page">
            <Outlet />
          </div>
        </main>
      </div>

      <style>{`
        @media (max-width: 860px) {
          [data-menu-btn="1"] { display: inline-flex !important; }
        }
      `}</style>
    </div>
  );
}
