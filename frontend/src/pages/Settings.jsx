import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import ConfirmDialog from '../components/ConfirmDialog';
import { StatusBadge } from './Dashboard';
import { MarketMateLogo, SupabaseLogo, GeminiLogo, RazorpayLogo } from '../components/AppLogos';

export default function Settings() {
  const { user, profile, businesses, activeBusiness, backendStatus, signOut, refreshMe } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [name, setName] = useState(profile?.full_name || '');
  const [busy, setBusy] = useState(false);

  const saveAccount = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/auth/profile', { full_name: name });
      await refreshMe();
      toast.success('Account updated');
    } catch (err) {
      toast.error(toast.fromError(err, 'Could not update account'));
    } finally {
      setBusy(false);
    }
  };

  const deleteBusiness = async () => {
    if (!activeBusiness) return;
    await api.del(`/business/${activeBusiness.id}`);
    toast.success('Business deleted');
    setConfirmDelete(false);
    await refreshMe();
    navigate('/app/business');
  };

  const cfg = [
    {
      label: 'Backend API',
      Logo: MarketMateLogo,
      ok: backendStatus !== null,
      value: backendStatus ? 'Connected' : 'Not reachable',
      fix: 'Ensure the server is running and check VITE_API_BASE_URL.',
    },
    {
      label: 'Application datastore',
      Logo: SupabaseLogo,
      ok: backendStatus?.supabase_configured,
      value: backendStatus?.supabase_configured ? 'Connected' : 'Not configured',
      fix: 'Configure database environment variables and restart the server.',
    },
    {
      label: 'Google Gemini AI',
      Logo: GeminiLogo,
      ok: backendStatus?.gemini_configured,
      value: backendStatus?.gemini_configured ? 'Connected' : 'Not configured',
      fix: 'Set GEMINI_API_KEY in your environment and restart. AI features stay disabled until then.',
    },
    {
      label: 'Razorpay payments',
      Logo: RazorpayLogo,
      ok: Boolean(backendStatus?.razorpay_configured),
      value: backendStatus?.razorpay_configured ? 'Configured' : 'Not configured (optional)',
      fix: 'Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in your environment. Orders work on Cash on Delivery without it.',
    },
  ];

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <h1>Settings</h1>
          <p>Account, integrations and data controls.</p>
        </div>
      </div>

      <div className="grid grid--2">
        <section className="card">
          <div className="card__header">
            <div>
              <h2 className="card__title">Integrations status</h2>
              <p className="card__subtitle">Live check of your configuration</p>
            </div>
          </div>

          <div className="grid" style={{ gap: '0.75rem' }}>
            {cfg.map((c) => {
              const Icon = c.Logo;
              return (
                <div
                  key={c.label}
                  className="flex-between"
                  style={{
                    padding: '0.85rem 1rem',
                    borderRadius: 'var(--r-sm)',
                    background: c.ok ? 'var(--success-bg)' : 'var(--warning-bg)',
                    border: `1px solid ${c.ok ? 'var(--green-200)' : '#f0dfae'}`,
                  }}
                >
                  <div className="flex-center gap-2" style={{ minWidth: 0 }}>
                    <Icon size={28} />
                    <div style={{ minWidth: 0 }}>
                      <strong className="small">{c.label}</strong>
                      <div className="tiny" style={{ color: 'var(--ink-500)' }}>{c.value}</div>
                      {!c.ok && <div className="tiny mt-1" style={{ color: '#7c5a12' }}>{c.fix}</div>}
                    </div>
                  </div>
                  <span className={`badge ${c.ok ? 'badge--green' : 'badge--amber'}`}>
                    {c.ok ? '● Ready' : '○ Setup'}
                  </span>
                </div>
              );
            })}
          </div>

          {!backendStatus && (
            <div className="alert alert--error mt-2" role="alert">
              Cannot reach the backend. Confirm it is running and that{' '}
              <code>VITE_API_BASE_URL</code> points at it.
            </div>
          )}
        </section>

        <div className="grid" style={{ alignContent: 'start', gap: '1.15rem' }}>
          <section className="card">
            <div className="card__header">
              <h2 className="card__title">Account</h2>
            </div>
            <div className="field">
              <label className="field__label">Signed in as</label>
              <input className="input" value={user?.email || ''} readOnly disabled />
            </div>
            <form onSubmit={saveAccount}>
              <div className="field">
                <label className="field__label" htmlFor="sname">Display name</label>
                <input
                  id="sname"
                  className="input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                />
              </div>
              <button type="submit" className="btn btn--secondary btn--sm" disabled={busy}>
                {busy ? 'Saving…' : 'Save'}
              </button>
            </form>
            <hr className="divider" />
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={async () => {
                await signOut();
                toast.success('Signed out');
                navigate('/');
              }}
            >
              ⏻ Sign out
            </button>
          </section>

          <section className="card">
            <div className="card__header">
              <h2 className="card__title">Your businesses</h2>
            </div>
            {(businesses || []).length === 0 && (
              <p className="muted small mb-0">No business created yet.</p>
            )}
            {(businesses || []).map((b) => (
              <div key={b.id} className="flex-between mb-1" style={{ paddingBottom: 8, borderBottom: '1px solid var(--cream-200)' }}>
                <div style={{ minWidth: 0 }}>
                  <strong className="small">{b.name}</strong>
                  <div className="tiny muted">{b.category || 'No category'} · {b.location || 'No location'}</div>
                </div>
                <StatusBadge status={b.is_active ? 'Active' : 'Inactive'} />
              </div>
            ))}
            <button
              type="button"
              className="btn btn--secondary btn--sm mt-2"
              onClick={() => navigate('/app/business')}
            >
              Manage profile
            </button>
          </section>

          <section className="card" style={{ borderColor: '#f5c6c2' }}>
            <div className="card__header">
              <h2 className="card__title" style={{ color: 'var(--danger)' }}>Danger zone</h2>
            </div>
            <p className="small muted">
              Deleting a business permanently removes its products, orders, customers and
              campaigns. This cannot be undone.
            </p>
            <button
              type="button"
              className="btn btn--danger btn--sm"
              disabled={!activeBusiness}
              onClick={() => setConfirmDelete(true)}
            >
              Delete current business
            </button>
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete this business?"
        message={`"${activeBusiness?.name}" and all of its data will be permanently removed.`}
        confirmLabel="Delete business"
        danger
        onConfirm={deleteBusiness}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  );
}
