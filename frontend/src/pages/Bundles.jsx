import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import useApi from '../hooks/useApi';
import api from '../services/api';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import EmptyState from '../components/EmptyState';
import { StatusBadge } from './Dashboard';

const inr = (n) =>
  '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });

const BUNDLE_TYPES = [
  { value: 'family', label: 'Family combo pack' },
  { value: 'festival', label: 'Festival gift box' },
  { value: 'bestseller', label: 'Best-seller combo' },
  { value: 'budget', label: 'Budget-friendly pack' },
  { value: 'premium', label: 'Premium bundle' },
  { value: 'bogo', label: 'Buy 2 get 1' },
  { value: 'subscription', label: 'Monthly subscription pack' },
];

const BUNDLE_STATUSES = ['Suggested', 'Approved', 'Active', 'Inactive', 'Rejected'];

function detailLines(err) {
  const d = err?.details;
  if (Array.isArray(d)) {
    return d.map((x) => `${x.field ? x.field + ': ' : ''}${x.message || ''}`);
  }
  if (d && typeof d === 'object') {
    return Object.entries(d).map(
      ([k, v]) =>
        `${k.replace(/_/g, ' ')}: ${
          typeof v === 'number' ? inr(v) : String(v)
        }`
    );
  }
  return [];
}

export default function Bundles() {
  const { activeBusiness } = useAuth();
  const bid = activeBusiness?.id;
  const toast = useToast();

  const [bundleType, setBundleType] = useState('bestseller');
  const [maxDiscount, setMaxDiscount] = useState(20);
  const [generating, setGenerating] = useState(false);
  const [suggestions, setSuggestions] = useState(null);
  const [genError, setGenError] = useState(null);

  const { data: bundles, loading, error, refetch } = useApi(
    bid ? '/recommendations/bundles' : null,
    { business_id: bid },
    { enabled: Boolean(bid) }
  );

  const { data: products } = useApi(
    bid ? '/products' : null,
    { business_id: bid, per_page: 100 },
    { enabled: Boolean(bid) }
  );

  const productCount = (products || []).length;
  const availableCount = (products || []).filter((p) => p.is_available).length;

  const [saveTarget, setSaveTarget] = useState(null);
  const [saveForm, setSaveForm] = useState({
    name: '',
    description: '',
    bundle_price: '',
    status: 'Approved',
  });
  const [saveError, setSaveError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [bundleDelete, setBundleDelete] = useState(null);

  async function generate(ev) {
    ev.preventDefault();
    setGenerating(true);
    setGenError(null);
    try {
      const res = await api.post('/recommendations/bundles', {
        business_id: bid,
        bundle_type: bundleType,
        max_discount_percent: Number(maxDiscount) || 0,
      });
      setSuggestions(res);
      if (!res?.bundles?.length) {
        toast.info(res?.note || 'No bundles could be suggested yet');
      }
    } catch (err) {
      setGenError(err);
    } finally {
      setGenerating(false);
    }
  }

  function openSave(b) {
    setSaveTarget(b);
    setSaveError(null);
    setSaveForm({
      name: b.name || '',
      description: b.tagline || '',
      bundle_price: String(b.bundle_price ?? ''),
      status: 'Approved',
    });
  }

  async function saveBundle(ev) {
    ev.preventDefault();
    setSaveError(null);
    if (saveForm.name.trim().length < 2) {
      setSaveError({ message: 'Give the bundle a name of at least 2 characters.' });
      return;
    }
    const price = Number(saveForm.bundle_price);
    if (saveForm.bundle_price === '' || Number.isNaN(price) || price <= 0) {
      setSaveError({ message: 'Bundle price must be greater than zero.' });
      return;
    }
    setSaving(true);
    try {
      await api.post('/recommendations/bundles/save', {
        business_id: bid,
        name: saveForm.name.trim(),
        description: saveForm.description.trim(),
        bundle_type: saveTarget.bundle_type,
        product_ids: saveTarget.product_ids,
        bundle_price: price,
        status: saveForm.status,
        ai_generated: true,
      });
      toast.success('Bundle saved to your catalogue');
      setSaveTarget(null);
      refetch();
    } catch (err) {
      setSaveError(err);
    } finally {
      setSaving(false);
    }
  }

  async function updateBundleStatus(b, status) {
    try {
      await api.patch(`/recommendations/bundles/${b.id}`, { status });
      toast.success(`${b.name} → ${status}`);
      refetch();
    } catch (err) {
      toast.fromError(err, 'Could not update bundle');
      refetch();
    }
  }

  async function confirmBundleDelete() {
    await api.del(`/recommendations/bundles/${bundleDelete.id}`);
    toast.success('Bundle deleted');
    setBundleDelete(null);
    refetch();
  }

  if (!bid) {
    return (
      <EmptyState
        icon="◫"
        title="Set up your business first"
        message="Bundle suggestions are computed from your own products, costs and prices — so we need a business profile first."
        action={
          <Link to="/app/business" className="btn btn--primary">
            Create business profile
          </Link>
        }
      />
    );
  }

  const saved = bundles || [];

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <h1>Bundles</h1>
          <p>
            {activeBusiness.name} · combo offers priced from your real product costs
          </p>
        </div>
      </div>

      <section className="card mb-3">
        <div className="card__header">
          <div>
            <h2 className="card__title">AI suggestions</h2>
            <p className="card__subtitle">
              Pick a bundle type and the deepest discount you can afford
            </p>
          </div>
        </div>

        <form onSubmit={generate} className="flex gap-2 wrap" style={{ alignItems: 'flex-end' }}>
          <div className="field mb-0" style={{ flex: '1 1 240px' }}>
            <span className="field__label">Bundle type</span>
            <select
              className="select"
              value={bundleType}
              onChange={(e) => setBundleType(e.target.value)}
            >
              {BUNDLE_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field mb-0" style={{ flex: '1 1 260px' }}>
            <span className="field__label">
              Maximum discount: <span className="mono">{maxDiscount}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={80}
              step={1}
              value={maxDiscount}
              onChange={(e) => setMaxDiscount(Number(e.target.value))}
              style={{ width: '100%', accentColor: 'var(--green-700)' }}
              aria-label="Maximum discount percent"
            />
          </div>
          <button type="submit" className="btn btn--primary" disabled={generating}>
            {generating && <span className="btn__spinner" aria-hidden="true" />}
            {generating ? 'Computing…' : 'Suggest bundles'}
          </button>
        </form>

        <div className="flex-between mt-2">
          <p className="tiny muted mb-0">
            Needs at least two available products · currently {availableCount} of {productCount}{' '}
            available
          </p>
        </div>

        {genError && (
          <div className="alert alert--error mt-2" role="alert">
            <div>
              <strong>{genError.message}</strong>
              {detailLines(genError).map((line, i) => (
                <div key={i}>{line}</div>
              ))}
            </div>
          </div>
        )}

        {productCount > 0 && availableCount < 2 && (
          <div className="alert alert--warning mt-2" role="alert">
            <div>
              Make at least two products available so a bundle can be built from them.
            </div>
          </div>
        )}

        {generating && (
          <div className="grid grid--3 mt-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="skeleton" style={{ height: 260 }} />
            ))}
          </div>
        )}

        {!generating && suggestions?.bundles?.length > 0 && (
          <>
            <div className="grid grid--3 mt-3">
              {suggestions.bundles.map((b, i) => (
                <section className="card" key={`${b.name}-${i}`}>
                  <div className="flex-between mb-1">
                    <h3 className="card__title" style={{ fontSize: '1rem' }}>
                      {b.name}
                    </h3>
                    <span className="badge badge--green">
                      {Number(b.discount_percent || 0).toFixed(0)}% off
                    </span>
                  </div>
                  {b.tagline && (
                    <p className="tiny muted" style={{ fontStyle: 'italic', marginTop: 0 }}>
                      {b.tagline}
                    </p>
                  )}
                  <div className="flex gap-1 wrap mb-2">
                    {(b.products || []).map((p) => (
                      <span key={p.id} className="badge badge--grey">
                        {p.name}
                      </span>
                    ))}
                  </div>
                  <div className="flex-between small mb-1">
                    <span className="muted">Bundle price</span>
                    <span>
                      <strong className="mono">{inr(b.bundle_price)}</strong>{' '}
                      <span
                        className="tiny muted mono"
                        style={{ textDecoration: 'line-through' }}
                      >
                        {inr(b.original_price)}
                      </span>
                    </span>
                  </div>
                  <div className="flex-between small mb-1">
                    <span className="muted">Buyer saves</span>
                    <span className="mono">{inr(b.customer_saving)}</span>
                  </div>
                  <div className="flex-between small mb-1">
                    <span className="muted">Your profit</span>
                    <span className="mono">{inr(b.estimated_profit)}</span>
                  </div>
                  <div className="flex-between small mb-1">
                    <span className="muted">Profit margin</span>
                    <span className="mono">
                      {Number(b.profit_margin_percent || 0).toFixed(1)}%
                    </span>
                  </div>
                  <div className="flex-between small mb-2">
                    <span className="muted">Total cost</span>
                    <span className="mono muted">{inr(b.total_cost)}</span>
                  </div>
                  <button
                    type="button"
                    className="btn btn--primary btn--block"
                    onClick={() => openSave(b)}
                  >
                    Save this bundle
                  </button>
                </section>
              ))}
            </div>
            {suggestions.note && (
              <p className="tiny muted mt-2 mb-0">{suggestions.note}</p>
            )}
          </>
        )}

        {!generating && suggestions && !suggestions.bundles?.length && (
          <div className="alert alert--info mt-3" role="alert">
            <div>{suggestions.note || 'No bundles available for this configuration yet.'}</div>
          </div>
        )}

        {!suggestions && !generating && (
          <p className="muted small mt-2 mb-0">
            Choose a bundle type and generate suggestions — every price below is recomputed from
            your own costs before it can be saved.
          </p>
        )}
      </section>

      <section className="card">
        <div className="card__header">
          <div>
            <h2 className="card__title">Your bundles</h2>
            <p className="card__subtitle">
              {saved.length} saved · prices are computed from real costs and never produce a loss —
              the server rejects any bundle that would lose money.
            </p>
          </div>
          {suggestions?.bundles?.length > 0 && (
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => setSuggestions(null)}
            >
              Clear suggestions
            </button>
          )}
        </div>

        {error && (
          <div className="alert alert--error mb-2" role="alert">
            {error.message}
          </div>
        )}

        {loading && (
          <div className="grid" style={{ gap: '0.6rem' }}>
            {[1, 2, 3].map((i) => (
              <div key={i} className="skeleton" style={{ height: 54 }} />
            ))}
          </div>
        )}

        {!loading && saved.length === 0 && (
          <p className="muted small mb-0">
            No saved bundles yet. Generate a suggestion above and save it here.
          </p>
        )}

        {!loading && saved.length > 0 && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Bundle</th>
                  <th>Type</th>
                  <th className="th-num">Price</th>
                  <th className="th-num">Profit</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {saved.map((b) => (
                  <tr key={b.id}>
                    <td>
                      <strong>{b.name}</strong>
                      <div className="tiny muted">
                        {(b.items || []).length} products
                        {b.description ? ` · ${b.description}` : ''}
                      </div>
                    </td>
                    <td>
                      <span className="badge badge--blue">{b.bundle_type}</span>
                    </td>
                    <td className="td-num">
                      <strong className="mono">{inr(b.bundle_price)}</strong>
                      <div className="tiny muted mono" style={{ textDecoration: 'line-through' }}>
                        {inr(b.original_price)}
                      </div>
                    </td>
                    <td className="td-num">
                      <span className="mono">{inr(b.estimated_profit)}</span>
                      <div className="tiny muted">
                        {Number(b.profit_margin_percent || 0).toFixed(1)}% margin
                      </div>
                    </td>
                    <td>
                      <div className="flex-center gap-1">
                        <StatusBadge status={b.status} />
                        <select
                          className="select"
                          style={{ width: 'auto', minWidth: 130 }}
                          value={b.status}
                          onChange={(e) => updateBundleStatus(b, e.target.value)}
                          aria-label={`Status for ${b.name}`}
                        >
                          {BUNDLE_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </div>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        onClick={() => setBundleDelete(b)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal
        open={Boolean(saveTarget)}
        title="Save bundle"
        onClose={() => setSaveTarget(null)}
        footer={
          <>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setSaveTarget(null)}
              disabled={saving}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="bundle-save-form"
              className="btn btn--primary"
              disabled={saving}
            >
              {saving && <span className="btn__spinner" aria-hidden="true" />}
              Save bundle
            </button>
          </>
        }
      >
        {saveTarget && (
          <form id="bundle-save-form" onSubmit={saveBundle}>
            {saveError && (
              <div className="alert alert--error mb-2" role="alert">
                <div>
                  <strong>{saveError.message}</strong>
                  {detailLines(saveError).map((line, i) => (
                    <div key={i}>{line}</div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex gap-1 wrap mb-2">
              {(saveTarget.products || []).map((p) => (
                <span key={p.id} className="badge badge--grey">
                  {p.name} · {inr(p.price)}
                </span>
              ))}
            </div>

            <div className="form-row">
              <div className="field">
                <span className="field__label">Bundle name *</span>
                <input
                  className="input"
                  value={saveForm.name}
                  onChange={(e) => setSaveForm((f) => ({ ...f, name: e.target.value }))}
                  maxLength={200}
                />
              </div>
              <div className="field">
                <span className="field__label">Status</span>
                <select
                  className="select"
                  value={saveForm.status}
                  onChange={(e) => setSaveForm((f) => ({ ...f, status: e.target.value }))}
                >
                  {BUNDLE_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-row">
              <div className="field">
                <span className="field__label">Bundle price (₹) *</span>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  className="input"
                  value={saveForm.bundle_price}
                  onChange={(e) =>
                    setSaveForm((f) => ({ ...f, bundle_price: e.target.value }))
                  }
                />
                <div className="field__hint">
                  Sold together at {inr(saveTarget.original_price)} · cost{' '}
                  {inr(saveTarget.total_cost)}
                </div>
              </div>
              <div className="field">
                <span className="field__label">Description / tagline</span>
                <input
                  className="input"
                  value={saveForm.description}
                  onChange={(e) =>
                    setSaveForm((f) => ({ ...f, description: e.target.value }))
                  }
                  maxLength={2000}
                />
              </div>
            </div>

            <div className="alert alert--info mb-0" role="status">
              <div>
                At {inr(saveForm.bundle_price || 0)} this bundle keeps{' '}
                {inr((Number(saveForm.bundle_price) || 0) - saveTarget.total_cost)} profit. The
                server recomputes cost and profit and rejects anything that would lose money.
              </div>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(bundleDelete)}
        title="Delete this bundle?"
        message={`“${bundleDelete?.name}” will be removed. Products are not affected.`}
        confirmLabel="Delete bundle"
        danger
        onConfirm={confirmBundleDelete}
        onCancel={() => setBundleDelete(null)}
      />
    </>
  );
}
