import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import useApi from '../hooks/useApi';
import api from '../services/api';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import EmptyState from '../components/EmptyState';
import StatCard from '../components/StatCard';
import { StatusBadge } from './Dashboard';

const inr = (n) =>
  '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });

const LEVEL_BADGE = {
  Bronze: 'badge--amber',
  Silver: 'badge--grey',
  Gold: 'badge--green',
  Platinum: 'badge--blue',
};

const EMPTY_CUSTOMER = {
  name: '',
  email: '',
  phone: '',
  address: '',
  city: '',
  notes: '',
  tags: '',
  marketing_consent: false,
};

const when = (iso) =>
  iso
    ? new Date(iso).toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '—';

const stars = (n) => {
  const r = Math.max(0, Math.min(5, Math.round(Number(n) || 0)));
  return '★'.repeat(r) + '☆'.repeat(5 - r);
};

function rowToForm(c) {
  return {
    name: c.name || '',
    email: c.email || '',
    phone: c.phone || '',
    address: c.address || '',
    city: c.city || '',
    notes: c.notes || '',
    tags: (c.tags || []).join(', '),
    marketing_consent: Boolean(c.marketing_consent),
  };
}

function toPayload(f) {
  return {
    name: f.name.trim(),
    email: f.email.trim() || null,
    phone: f.phone.trim() || null,
    address: f.address.trim() || null,
    city: f.city.trim() || null,
    notes: f.notes.trim() || null,
    tags: String(f.tags || '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean),
    marketing_consent: Boolean(f.marketing_consent),
  };
}

function detailLines(err) {
  if (!Array.isArray(err?.details)) return [];
  return err.details.map(
    (d) => `${d.field ? d.field + ': ' : ''}${d.message || ''}`
  );
}

function Field({ label, error, hint, children }) {
  return (
    <div className="field">
      <span className="field__label">{label}</span>
      {children}
      {error ? (
        <div className="field__error">{error}</div>
      ) : hint ? (
        <div className="field__hint">{hint}</div>
      ) : null}
    </div>
  );
}

export default function Customers() {
  const { activeBusiness } = useAuth();
  const bid = activeBusiness?.id;
  const toast = useToast();

  const [tab, setTab] = useState('customers');
  const [q, setQ] = useState('');
  const [dq, setDq] = useState('');

  useEffect(() => {
    const t = setTimeout(() => setDq(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  const { data: customers, loading, error, refetch } = useApi(
    bid ? '/customers' : null,
    { business_id: bid, q: dq || undefined, per_page: 100 },
    { enabled: Boolean(bid) }
  );

  const { data: products } = useApi(
    bid ? '/products' : null,
    { business_id: bid, per_page: 100 },
    { enabled: Boolean(bid) }
  );

  const {
    data: segments,
    loading: segLoading,
    setData: setSegments,
  } = useApi(bid ? '/customers/segments' : null, { business_id: bid }, { enabled: Boolean(bid) });

  const [revStatus, setRevStatus] = useState('All');
  const { data: reviews, loading: revLoading, refetch: refetchReviews } = useApi(
    bid ? '/customers/reviews' : null,
    { business_id: bid, status: revStatus === 'All' ? undefined : revStatus },
    { enabled: Boolean(bid) }
  );

  const [detailId, setDetailId] = useState(null);
  const {
    data: detail,
    loading: detailLoading,
    error: detailError,
  } = useApi(detailId ? `/customers/${detailId}` : null, null, { enabled: Boolean(detailId) });

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_CUSTOMER);
  const [formErrors, setFormErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [reviewDelete, setReviewDelete] = useState(null);
  const [regenBusy, setRegenBusy] = useState(false);

  const [analysis, setAnalysis] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);

  const list = customers || [];
  const productMap = Object.fromEntries((products || []).map((p) => [p.id, p]));
  const consented = list.filter((c) => c.marketing_consent).length;
  const repeat = list.filter((c) => Number(c.total_orders) > 1).length;
  const lifetimeSpend = list.reduce((s, c) => s + (Number(c.total_spent) || 0), 0);

  const setF = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_CUSTOMER);
    setFormErrors({});
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(c) {
    setEditing(c);
    setForm(rowToForm(c));
    setFormErrors({});
    setFormError(null);
    setModalOpen(true);
  }

  async function saveCustomer(ev) {
    ev.preventDefault();
    setFormError(null);
    const errs = {};
    if (form.name.trim().length < 1) errs.name = 'Name is required.';
    if (form.email && !/^\S+@\S+\.\S+$/.test(form.email.trim())) {
      errs.email = 'Enter a valid email address.';
    }
    setFormErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    try {
      const payload = toPayload(form);
      if (editing) await api.patch(`/customers/${editing.id}`, payload);
      else await api.post('/customers', { ...payload, business_id: bid });
      toast.success(editing ? 'Customer updated' : 'Customer added');
      setModalOpen(false);
      refetch();
    } catch (err) {
      setFormError(err);
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    await api.del(`/customers/${deleteTarget.id}`);
    toast.success('Customer deleted');
    setDeleteTarget(null);
    setDetailId(null);
    refetch();
  }

  async function regenerate() {
    setRegenBusy(true);
    try {
      const res = await api.post('/customers/segments', { business_id: bid });
      setSegments(res);
      toast.success('Segments recomputed from your order data');
    } catch (err) {
      toast.fromError(err, 'Could not recompute segments');
    } finally {
      setRegenBusy(false);
    }
  }

  async function moderate(r, status) {
    try {
      await api.patch(`/customers/reviews/${r.id}`, { status });
      toast.success(`Review marked ${status}`);
      refetchReviews();
    } catch (err) {
      toast.fromError(err, 'Could not update the review');
    }
  }

  async function confirmReviewDelete() {
    await api.del(`/customers/reviews/${reviewDelete.id}`);
    toast.success('Review deleted');
    setReviewDelete(null);
    refetchReviews();
  }

  async function runAnalysis() {
    setAnalyzing(true);
    try {
      const res = await api.post('/customers/reviews/analyze', { business_id: bid });
      setAnalysis(res);
      toast.success('Analysis complete');
    } catch (err) {
      toast.fromError(err, 'Could not analyse reviews');
    } finally {
      setAnalyzing(false);
    }
  }

  if (!bid) {
    return (
      <EmptyState
        icon="☺"
        title="Set up your business first"
        message="Customers, segments and reviews are all linked to your business profile."
        action={
          <Link to="/app/business" className="btn btn--primary">
            Create business profile
          </Link>
        }
      />
    );
  }

  const summary = analysis?.summary;

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <h1>Customers</h1>
          <p>
            {activeBusiness.name} · profiles, segments and reviews from real orders
          </p>
        </div>
        <div className="page-head__actions">
          <button type="button" className="btn btn--primary" onClick={openCreate}>
            + Add customer
          </button>
        </div>
      </div>

      <div className="tabs" role="tablist">
        <button
          type="button"
          className={`tab${tab === 'customers' ? ' active' : ''}`}
          onClick={() => setTab('customers')}
        >
          Customers ({list.length})
        </button>
        <button
          type="button"
          className={`tab${tab === 'segments' ? ' active' : ''}`}
          onClick={() => setTab('segments')}
        >
          Segments ({(segments?.segments || []).length})
        </button>
        <button
          type="button"
          className={`tab${tab === 'reviews' ? ' active' : ''}`}
          onClick={() => setTab('reviews')}
        >
          Reviews ({(reviews || []).length})
        </button>
      </div>

      {tab === 'customers' && (
        <>
          <div className="grid grid--4 mb-3">
            <StatCard label="Customers" value={loading ? '…' : list.length} sub="In this business" />
            <StatCard
              label="Repeat buyers"
              value={loading ? '…' : repeat}
              sub="More than one order"
            />
            <StatCard
              label="Marketing consent"
              value={loading ? '…' : `${list.length ? Math.round((consented / list.length) * 100) : 0}%`}
              sub={`${consented} of ${list.length} opted in`}
            />
            <StatCard
              label="Lifetime spend"
              value={loading ? '…' : inr(lifetimeSpend)}
              sub="Sum of customer totals"
            />
          </div>

          <div className="flex gap-1 wrap mb-2" style={{ alignItems: 'center' }}>
            <input
              className="input"
              placeholder="Search name, email or phone…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              style={{ flex: '1 1 260px', maxWidth: 420 }}
              aria-label="Search customers"
            />
            <button type="button" className="btn btn--primary" onClick={openCreate}>
              + Add customer
            </button>
          </div>

          {error && (
            <div className="alert alert--error mb-2" role="alert">
              {error.message}
            </div>
          )}

          {loading && (
            <div className="grid" style={{ gap: '0.6rem' }}>
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="skeleton" style={{ height: 54 }} />
              ))}
            </div>
          )}

          {!loading && list.length === 0 && (
            <EmptyState
              icon="☺"
              title={dq ? 'No customers match your search' : 'No customers yet'}
              message={
                dq
                  ? 'Try another name, email or phone number.'
                  : 'Customers are created automatically at checkout — or add them manually here.'
              }
              action={
                <button type="button" className="btn btn--primary" onClick={openCreate}>
                  Add customer
                </button>
              }
            />
          )}

          {!loading && list.length > 0 && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Contact</th>
                    <th className="th-num">Orders</th>
                    <th className="th-num">Spent</th>
                    <th>Loyalty</th>
                    <th>Consent</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <div className="flex-center gap-1">
                          <span className="avatar">{(c.name || '?').charAt(0).toUpperCase()}</span>
                          <div>
                            <strong>{c.name}</strong>
                            {(c.tags || []).length > 0 && (
                              <div className="tiny muted">{c.tags.join(', ')}</div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="small">
                        <div>{c.email || '—'}</div>
                        <div className="tiny muted">{c.phone || ''}</div>
                      </td>
                      <td className="td-num mono">{Number(c.total_orders) || 0}</td>
                      <td className="td-num mono">
                        <strong>{inr(c.total_spent)}</strong>
                      </td>
                      <td>
                        <span className={`badge ${LEVEL_BADGE[c.loyalty_level] || 'badge--grey'}`}>
                          {c.loyalty_level || 'Bronze'}
                        </span>
                        <div className="tiny muted mono">{Number(c.loyalty_points) || 0} pts</div>
                      </td>
                      <td>
                        {c.marketing_consent ? (
                          <span className="badge badge--green">✓ Yes</span>
                        ) : (
                          <span className="badge badge--grey">✗ No</span>
                        )}
                      </td>
                      <td>
                        <div className="flex gap-1">
                          <button
                            type="button"
                            className="btn btn--secondary btn--sm"
                            onClick={() => setDetailId(c.id)}
                          >
                            View
                          </button>
                          <button
                            type="button"
                            className="btn btn--ghost btn--sm"
                            onClick={() => openEdit(c)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn--ghost btn--sm"
                            onClick={() => setDeleteTarget(c)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {tab === 'segments' && (
        <>
          <div className="flex-between mb-2">
            <p className="muted small mb-0" style={{ maxWidth: 640 }}>
              Segments are derived from actual order history — no guessing, no purchased lists.
            </p>
            <button
              type="button"
              className="btn btn--primary"
              onClick={regenerate}
              disabled={regenBusy}
            >
              {regenBusy && <span className="btn__spinner" aria-hidden="true" />}
              {regenBusy ? 'Recomputing…' : 'Regenerate segments'}
            </button>
          </div>

          {segments?.privacy_note && (
            <div className="alert alert--info mb-2" role="note">
              <div>{segments.privacy_note}</div>
            </div>
          )}

          {segLoading && (
            <div className="grid grid--3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="skeleton" style={{ height: 190 }} />
              ))}
            </div>
          )}

          {!segLoading && (segments?.segments || []).length === 0 && (
            <EmptyState
              icon="▦"
              title="No segments yet"
              message="Add customers and orders, then regenerate segments to group them by real behaviour."
              action={
                <button type="button" className="btn btn--primary" onClick={regenerate}>
                  Generate segments
                </button>
              }
            />
          )}

          {!segLoading && (segments?.segments || []).length > 0 && (
            <div className="grid grid--3">
              {segments.segments.map((seg) => (
                <section className="card" key={seg.segment_type}>
                  <div className="flex-between mb-1">
                    <h2 className="card__title" style={{ fontSize: '1rem' }}>
                      {seg.name}
                    </h2>
                    <span className="badge badge--blue">{seg.customer_count}</span>
                  </div>
                  <p className="tiny muted" style={{ marginTop: 0 }}>
                    {seg.description}
                  </p>

                  {(seg.customers || []).length === 0 ? (
                    <p className="muted small mb-2">No customers in this segment.</p>
                  ) : (
                    <div className="mb-2">
                      {(seg.customers || []).slice(0, 10).map((c) => (
                        <div
                          key={c.id}
                          className="flex-between small mb-0"
                          style={{ paddingBottom: 4 }}
                        >
                          <span>{c.name}</span>
                          <span className="mono muted tiny">
                            {inr(c.total_spent)}
                            {c.marketing_consent ? ' ✓' : ''}
                          </span>
                        </div>
                      ))}
                      {(seg.customers || []).length > 10 && (
                        <div className="tiny muted mt-1">
                          +{(seg.customers || []).length - 10} more
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex-between tiny muted mb-1">
                    <span>
                      {seg.consented_count} of {seg.customer_count} consented to marketing
                    </span>
                    <span>{inr((seg.customers || []).reduce((s, c) => s + (Number(c.total_spent) || 0), 0))}</span>
                  </div>

                  {seg.suggestion && (
                    <div className="alert alert--success mb-0">
                      <div>{seg.suggestion}</div>
                    </div>
                  )}
                </section>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'reviews' && (
        <>
          <div className="flex gap-1 wrap mb-2" style={{ alignItems: 'center' }}>
            <select
              className="select"
              value={revStatus}
              onChange={(e) => setRevStatus(e.target.value)}
              style={{ flex: '0 1 200px' }}
              aria-label="Filter reviews by status"
            >
              {['All', 'Pending', 'Approved', 'Rejected'].map((s) => (
                <option key={s} value={s}>
                  {s} reviews
                </option>
              ))}
            </select>
            <div style={{ flex: '1 1 auto' }} />
            <button
              type="button"
              className="btn btn--primary"
              onClick={runAnalysis}
              disabled={analyzing}
            >
              {analyzing && <span className="btn__spinner" aria-hidden="true" />}
              {analyzing ? 'Analysing…' : 'Analyze reviews'}
            </button>
          </div>

          {revLoading && (
            <div className="grid" style={{ gap: '0.7rem' }}>
              {[1, 2, 3].map((i) => (
                <div key={i} className="skeleton" style={{ height: 120 }} />
              ))}
            </div>
          )}

          {!revLoading && (reviews || []).length === 0 && (
            <EmptyState
              icon="★"
              title={revStatus === 'All' ? 'No reviews yet' : `No ${revStatus.toLowerCase()} reviews`}
              message="Reviews submitted through your storefront appear here for moderation."
            />
          )}

          {!revLoading &&
            (reviews || []).map((r) => (
              <article className="card mb-2" key={r.id}>
                <div className="flex-between mb-1">
                  <div>
                    <span style={{ color: 'var(--warning)', letterSpacing: 2 }}>
                      {stars(r.rating)}
                    </span>
                    <strong className="small" style={{ marginLeft: 8 }}>
                      {r.title || 'Untitled review'}
                    </strong>
                    <div className="tiny muted">
                      {productMap[r.product_id]?.name || 'Unknown product'} ·{' '}
                      {when(r.created_at)}
                      {r.is_verified_purchase ? ' · verified purchase' : ''}
                    </div>
                  </div>
                  <StatusBadge status={r.status} />
                </div>
                <p className="small mb-2">{r.comment || 'No written comment.'}</p>
                <div className="flex gap-1 wrap">
                  {r.status !== 'Approved' && (
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      onClick={() => moderate(r, 'Approved')}
                    >
                      Approve
                    </button>
                  )}
                  {r.status !== 'Rejected' && (
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      onClick={() => moderate(r, 'Rejected')}
                    >
                      Reject
                    </button>
                  )}
                  {r.status === 'Approved' && (
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() => moderate(r, 'Pending')}
                    >
                      Send back to pending
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={() => setReviewDelete(r)}
                  >
                    Delete
                  </button>
                </div>
              </article>
            ))}

          {analysis && (
            <section className="card mt-3">
              <div className="card__header">
                <div>
                  <h2 className="card__title">Review analysis</h2>
                  <p className="card__subtitle">{summary?.note || 'Computed from your reviews'}</p>
                </div>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => setAnalysis(null)}
                >
                  Dismiss
                </button>
              </div>

              {!summary || summary.total === 0 ? (
                <div className="alert alert--info mb-0">
                  <div>{summary?.message || 'No approved reviews to analyse yet.'}</div>
                </div>
              ) : (
                <>
                  <div className="grid grid--4 mb-2">
                    <StatCard label="Reviews analysed" value={summary.total} />
                    <StatCard
                      label="Average rating"
                      value={`${Number(summary.average_rating || 0).toFixed(1)} / 5`}
                      sub="Approved reviews only"
                    />
                    <StatCard
                      label="Positive"
                      value={summary.positive_count}
                      sub="4–5 stars"
                    />
                    <StatCard
                      label="Negative"
                      value={summary.negative_count}
                      sub="1–2 stars"
                      alert={Number(summary.negative_count) > 0}
                    />
                  </div>

                  <div className="grid grid--2">
                    <div>
                      <div className="field__label">Rating distribution</div>
                      {[5, 4, 3, 2, 1].map((star) => {
                        const count = Number(summary.rating_distribution?.[String(star)] || 0);
                        const pct = summary.total ? (count / summary.total) * 100 : 0;
                        return (
                          <div key={star} className="mb-1">
                            <div className="flex-between tiny">
                              <span className="muted">{star} ★</span>
                              <span className="mono muted">{count}</span>
                            </div>
                            <div className="progress">
                              <div className="progress__bar" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div>
                      <div className="field__label">Themes customers mention</div>
                      {(summary.themes || []).length === 0 ? (
                        <p className="muted small mb-0">No recurring themes detected.</p>
                      ) : (
                        <div className="flex gap-1 wrap mb-2">
                          {summary.themes.map((t) => (
                            <span key={t.theme} className="badge badge--grey">
                              {t.theme} · {t.mentions}
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="field__label">Neutral reviews</div>
                      <p className="small mb-0">{summary.neutral_count || 0} at 3 stars</p>
                    </div>
                  </div>

                  <div className="divider" />

                  <div className="field__label">Recommended actions</div>
                  {(analysis.recommendations || []).length === 0 ? (
                    <p className="muted small mb-0">Nothing to act on yet.</p>
                  ) : (
                    analysis.recommendations.map((rec, i) => (
                      <div
                        key={i}
                        className={`alert alert--${
                          rec.priority === 'high'
                            ? 'warning'
                            : rec.priority === 'medium'
                            ? 'info'
                            : 'success'
                        } mb-1`}
                      >
                        <div>
                          <strong>
                            {rec.title}
                            {rec.source === 'ai' && (
                              <span className="badge badge--blue" style={{ marginLeft: 8 }}>
                                AI
                              </span>
                            )}
                          </strong>
                          {rec.body}
                        </div>
                      </div>
                    ))
                  )}
                </>
              )}
            </section>
          )}
        </>
      )}

      {/* -------------------------------------------------------- Add / edit */}
      <Modal
        open={modalOpen}
        title={editing ? `Edit ${editing.name}` : 'Add customer'}
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setModalOpen(false)}
              disabled={saving}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="customer-form"
              className="btn btn--primary"
              disabled={saving}
            >
              {saving && <span className="btn__spinner" aria-hidden="true" />}
              {editing ? 'Save changes' : 'Add customer'}
            </button>
          </>
        }
      >
        <form id="customer-form" onSubmit={saveCustomer}>
          {formError && (
            <div className="alert alert--error mb-2" role="alert">
              <div>
                <strong>{formError.message}</strong>
                {detailLines(formError).map((line, i) => (
                  <div key={i}>{line}</div>
                ))}
              </div>
            </div>
          )}

          <div className="form-row">
            <Field label="Name *" error={formErrors.name}>
              <input
                className={`input${formErrors.name ? ' input--error' : ''}`}
                value={form.name}
                onChange={(e) => setF('name', e.target.value)}
                maxLength={150}
              />
            </Field>
            <Field label="Email" error={formErrors.email}>
              <input
                type="email"
                className={`input${formErrors.email ? ' input--error' : ''}`}
                value={form.email}
                onChange={(e) => setF('email', e.target.value)}
                placeholder="buyer@example.com"
                maxLength={200}
              />
            </Field>
            <Field label="Phone">
              <input
                className="input"
                value={form.phone}
                onChange={(e) => setF('phone', e.target.value)}
                placeholder="+91…"
                maxLength={40}
              />
            </Field>
          </div>

          <div className="form-row">
            <Field label="Address">
              <input
                className="input"
                value={form.address}
                onChange={(e) => setF('address', e.target.value)}
                maxLength={600}
              />
            </Field>
            <Field label="City">
              <input
                className="input"
                value={form.city}
                onChange={(e) => setF('city', e.target.value)}
                maxLength={120}
              />
            </Field>
          </div>

          <Field label="Notes">
            <textarea
              className="textarea"
              value={form.notes}
              onChange={(e) => setF('notes', e.target.value)}
              rows={3}
              placeholder="Preferences, allergies, delivery notes…"
            />
          </Field>

          <Field label="Tags" hint="Comma-separated, e.g. festival, promo, regular">
            <input
              className="input"
              value={form.tags}
              onChange={(e) => setF('tags', e.target.value)}
            />
          </Field>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={form.marketing_consent}
              onChange={(e) => setF('marketing_consent', e.target.checked)}
            />
            <span>Agreed to receive marketing messages</span>
          </label>
        </form>
      </Modal>

      {/* --------------------------------------------------- Customer detail */}
      <Modal
        open={Boolean(detailId)}
        title={detail?.customer?.name || 'Customer'}
        onClose={() => setDetailId(null)}
        wide
        footer={
          <button type="button" className="btn btn--secondary" onClick={() => setDetailId(null)}>
            Close
          </button>
        }
      >
        {detailError && (
          <div className="alert alert--error" role="alert">
            {detailError.message}
          </div>
        )}
        {!detail && detailLoading && <div className="skeleton" style={{ height: 240 }} />}
        {detail && detail.customer && detail.customer.id !== detailId && detailLoading && (
          <div className="skeleton" style={{ height: 240 }} />
        )}
        {detail && detail.customer && detail.customer.id === detailId && (
          <>
            <div className="flex gap-1 wrap mb-2">
              <span
                className={`badge ${LEVEL_BADGE[detail.customer.loyalty_level] || 'badge--grey'}`}
              >
                {detail.customer.loyalty_level || 'Bronze'} ·{' '}
                {Number(detail.customer.loyalty_points) || 0} pts
              </span>
              <span className="badge badge--grey">
                {Number(detail.customer.total_orders) || 0} orders
              </span>
              <span className="badge badge--green">{inr(detail.customer.total_spent)} spent</span>
              {detail.customer.marketing_consent ? (
                <span className="badge badge--blue">Marketing consent ✓</span>
              ) : (
                <span className="badge badge--grey">No marketing consent</span>
              )}
            </div>

            <div className="grid grid--2 mb-2">
              <div>
                <div className="field__label">Contact</div>
                <p className="small mb-0">
                  {detail.customer.email || 'No email'}
                  {detail.customer.phone && (
                    <>
                      <br />
                      {detail.customer.phone}
                    </>
                  )}
                </p>
                <p className="small muted mb-0 mt-1">
                  {detail.customer.address || 'No address'}
                  {detail.customer.city ? `, ${detail.customer.city}` : ''}
                </p>
                {(detail.customer.tags || []).length > 0 && (
                  <div className="flex gap-1 wrap mt-1">
                    {detail.customer.tags.map((t) => (
                      <span key={t} className="badge badge--grey">
                        {t}
                      </span>
                    ))}
                  </div>
                )}
                {detail.customer.notes && (
                  <p className="tiny muted mt-1">Note: {detail.customer.notes}</p>
                )}
              </div>
              <div>
                <div className="field__label">Activity</div>
                <div className="flex-between small">
                  <span className="muted">First order</span>
                  <span className="mono">{when(detail.customer.first_order_at)}</span>
                </div>
                <div className="flex-between small">
                  <span className="muted">Last order</span>
                  <span className="mono">{when(detail.customer.last_order_at)}</span>
                </div>
                <div className="flex-between small">
                  <span className="muted">Lifetime spend</span>
                  <span className="mono">{inr(detail.customer.total_spent)}</span>
                </div>
              </div>
            </div>

            <div className="field__label">Orders</div>
            {(detail.orders || []).length === 0 ? (
              <p className="muted small mb-2">No orders yet.</p>
            ) : (
              <div className="table-wrap mb-2">
                <table>
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Date</th>
                      <th className="th-num">Total</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.orders.map((o) => (
                      <tr key={o.id}>
                        <td className="mono">{o.order_number}</td>
                        <td className="tiny muted">{when(o.placed_at)}</td>
                        <td className="td-num mono">{inr(o.total)}</td>
                        <td>
                          <StatusBadge status={o.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="grid grid--2">
              <div>
                <div className="field__label">Loyalty transactions</div>
                {(detail.loyalty_transactions || []).length === 0 ? (
                  <p className="muted small mb-0">No points activity yet.</p>
                ) : (
                  detail.loyalty_transactions.map((t) => (
                    <div
                      key={t.id}
                      className="flex-between small mb-0"
                      style={{ paddingBottom: 5, borderBottom: '1px solid var(--cream-200)' }}
                    >
                      <span className="tiny">{t.description || t.type}</span>
                      <span className="mono tiny">
                        {Number(t.points) > 0 ? '+' : ''}
                        {Number(t.points) || 0} → {Number(t.balance_after) || 0}
                      </span>
                    </div>
                  ))
                )}
              </div>
              <div>
                <div className="field__label">Referrals</div>
                {(detail.referrals || []).length === 0 ? (
                  <p className="muted small mb-0">No referrals recorded.</p>
                ) : (
                  detail.referrals.map((ref) => (
                    <div
                      key={ref.id}
                      className="flex-between small mb-0"
                      style={{ paddingBottom: 5, borderBottom: '1px solid var(--cream-200)' }}
                    >
                      <span className="mono tiny">{ref.code}</span>
                      <span className="tiny">
                        <StatusBadge status={ref.status || 'Pending'} />
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete this customer?"
        message={`“${deleteTarget?.name}” and their profile will be removed. Past orders keep their recorded totals.`}
        confirmLabel="Delete customer"
        danger
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(reviewDelete)}
        title="Delete this review?"
        message="The review will be permanently removed and no longer analysed."
        confirmLabel="Delete review"
        danger
        onConfirm={confirmReviewDelete}
        onCancel={() => setReviewDelete(null)}
      />
    </>
  );
}
