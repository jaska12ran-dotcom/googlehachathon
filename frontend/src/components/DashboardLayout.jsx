import React, { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { MarketMateLogo, GeminiLogo, NavIcon } from './AppLogos';
import Modal from './Modal';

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

const SIDEBAR_STORAGE_KEY = 'marketmate.sidebarCollapsed';

export default function DashboardLayout() {
  const { user, profile, activeBusiness, businesses, selectBusiness, signOut, backendStatus } =
    useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [cmdIndex, setCmdIndex] = useState(0);
  const [copiedLink, setCopiedLink] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  const menuRef = useRef(null);
  const cmdInputRef = useRef(null);

  useEffect(() => {
    setOpen(false);
    setMenuOpen(false);
    setCmdOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [collapsed]);

  useEffect(() => {
    const onGlobalKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, []);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onDocDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, [menuOpen]);

  useEffect(() => {
    if (cmdOpen) {
      setCmdQuery('');
      setCmdIndex(0);
      const timer = setTimeout(() => cmdInputRef.current?.focus(), 40);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [cmdOpen]);

  const handleSignOut = async () => {
    await signOut();
    toast.success('Signed out');
    navigate('/');
  };

  const storePath = activeBusiness ? `/store/${activeBusiness.id}` : null;

  const copyStoreUrl = async () => {
    if (!storePath) return;
    const fullUrl = `${window.location.origin}${storePath}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedLink(true);
      toast.success('Storefront link copied');
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      toast.info(fullUrl);
    }
  };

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

  const commandItems = useMemo(() => {
    const list = [];
    for (const group of NAV) {
      for (const item of group.items) {
        list.push({
          id: item.to,
          label: item.label,
          section: group.section,
          icon: item.icon,
          run: () => handleNav(item),
        });
      }
    }
    if (storePath) {
      list.push({
        id: 'copy-storefront',
        label: 'Copy storefront share link',
        section: 'Quick action',
        icon: 'storefront',
        run: () => copyStoreUrl(),
      });
    }
    list.push({
      id: 'toggle-sidebar',
      label: collapsed ? 'Expand navigation rail' : 'Collapse navigation rail',
      section: 'Workspace',
      icon: 'settings',
      run: () => setCollapsed((v) => !v),
    });
    const q = cmdQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.section.toLowerCase().includes(q)
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cmdQuery, storePath, collapsed]);

  useEffect(() => {
    if (cmdIndex >= commandItems.length) {
      setCmdIndex(0);
    }
  }, [commandItems.length, cmdIndex]);

  const executeCommand = (item) => {
    if (!item) return;
    setCmdOpen(false);
    item.run();
  };

  const initials = (profile?.full_name || user?.email || '?')
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0].toUpperCase())
    .join('');

  const aiReady = backendStatus?.gemini_configured;

  return (
    <div className={`app-shell${collapsed ? ' app-shell--collapsed' : ''}`}>
      {open && <div className="sidebar-scrim" onClick={() => setOpen(false)} />}

      <aside className={`sidebar${open ? ' open' : ''}`}>
        <div className="sidebar__brand">
          <div className="sidebar__brand-main">
            <MarketMateLogo size={32} />
            <span className="sidebar__brand-text">MarketMate AI</span>
          </div>
          <button
            type="button"
            className="sidebar__collapse-btn"
            onClick={() => setCollapsed((v) => !v)}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              {collapsed ? (
                <path d="M6 3.5L10.5 8L6 12.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              ) : (
                <path d="M10 3.5L5.5 8L10 12.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              )}
            </svg>
          </button>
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
                    title={collapsed ? item.label : undefined}
                    style={{
                      width: '100%',
                      border: 'none',
                      background: 'none',
                      cursor: 'pointer',
                      textAlign: 'left',
                      font: 'inherit',
                    }}
                    onClick={() => handleNav(item)}
                  >
                    <span className="nav-link__icon" aria-hidden="true">
                      <NavIcon name={item.icon} size={18} />
                    </span>
                    <span className="nav-link__label">{item.label}</span>
                    <span
                      className="nav-link__ext"
                      aria-hidden="true"
                      style={{ marginLeft: 'auto', fontSize: '0.72rem', opacity: 0.65 }}
                    >
                      ↗
                    </span>
                  </button>
                ) : (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    title={collapsed ? item.label : undefined}
                    className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
                  >
                    <span className="nav-link__icon" aria-hidden="true">
                      <NavIcon name={item.icon} size={18} />
                    </span>
                    <span className="nav-link__label">{item.label}</span>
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
            title={aiReady ? 'Gemini AI ready' : 'Configure GEMINI_API_KEY'}
            style={{
              width: '100%',
              background: 'none',
              border: 'none',
              padding: 0,
              color: 'inherit',
              font: 'inherit',
              cursor: 'pointer',
              textAlign: 'left',
              justifyContent: collapsed ? 'center' : 'flex-start',
            }}
          >
            <GeminiLogo size={18} />
            <span className="sidebar__footer-label">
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

          <button
            type="button"
            className="cmd-trigger"
            onClick={() => setCmdOpen(true)}
            aria-label="Quick jump to any workspace tool"
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <circle cx="7" cy="7" r="4.8" stroke="currentColor" strokeWidth="1.6" />
              <path d="M10.8 10.8L14 14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
            <span className="cmd-trigger__text">Quick jump</span>
            <kbd className="cmd-trigger__kbd">⌘K</kbd>
          </button>

          <div className="topbar__spacer" />

          {storePath && (
            <div className="flex-center gap-1" style={{ flexWrap: 'nowrap' }}>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={copyStoreUrl}
                title="Copy storefront link"
                aria-label="Copy storefront link"
              >
                {copiedLink ? '✓ Copied' : 'Copy link'}
              </button>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => navigate(storePath)}
              >
                <NavIcon name="storefront" size={15} />
                <span>View Storefront</span>
              </button>
            </div>
          )}

          {businesses.length > 1 && (
            <select
              className="select"
              style={{ width: 'auto', maxWidth: 220, padding: '0.45rem 2rem 0.45rem 0.7rem', fontSize: '0.85rem' }}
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

          <div ref={menuRef} style={{ position: 'relative' }}>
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

      <Modal
        open={cmdOpen}
        title="Quick jump"
        onClose={() => setCmdOpen(false)}
      >
        <div className="mb-2">
          <input
            ref={cmdInputRef}
            type="search"
            className="input"
            placeholder="Search pages or actions (e.g. products, orders, pricing)…"
            value={cmdQuery}
            onChange={(e) => {
              setCmdQuery(e.target.value);
              setCmdIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setCmdIndex((i) => (commandItems.length ? (i + 1) % commandItems.length : 0));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setCmdIndex((i) =>
                  commandItems.length ? (i - 1 + commandItems.length) % commandItems.length : 0
                );
              } else if (e.key === 'Enter' && commandItems[cmdIndex]) {
                e.preventDefault();
                executeCommand(commandItems[cmdIndex]);
              }
            }}
            aria-label="Filter pages and quick actions"
          />
        </div>

        {commandItems.length === 0 ? (
          <p className="muted small mb-0">No matching workspace tools found.</p>
        ) : (
          <div className="cmd-list" role="listbox" aria-label="Workspace destinations">
            {commandItems.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={idx === cmdIndex}
                className={`cmd-item${idx === cmdIndex ? ' is-selected' : ''}`}
                onMouseEnter={() => setCmdIndex(idx)}
                onClick={() => executeCommand(item)}
              >
                <span className="flex-center gap-1">
                  <span style={{ color: 'var(--green-700)', display: 'grid', placeItems: 'center' }}>
                    <NavIcon name={item.icon} size={17} />
                  </span>
                  <span className="small" style={{ fontWeight: 600, color: 'var(--ink-900)' }}>
                    {item.label}
                  </span>
                </span>
                <span className="tiny muted">{item.section}</span>
              </button>
            ))}
          </div>
        )}
      </Modal>

      <style>{`
        @media (max-width: 860px) {
          [data-menu-btn="1"] { display: inline-flex !important; }
          .cmd-trigger__text, .cmd-trigger__kbd { display: none; }
        }
      `}</style>
    </div>
  );
}
