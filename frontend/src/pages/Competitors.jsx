import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api from '../services/api';
import EmptyState from '../components/EmptyState';
import StatCard from '../components/StatCard';

const inr = (n) =>
  '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });

const EMPTY_ROW = {
  name: '',
  category: '',
  price: '',
  description: '',
  offers: '',
  reviews: '',
};

const SWOT_SECTIONS = [
  { key: 'strengths', title: 'Strengths', badge: 'badge--green', color: 'var(--success)' },
  { key: 'weaknesses', title: 'Weaknesses', badge: 'badge--red', color: 'var(--danger)' },
  { key: 'opportunities', title: 'Opportunities', badge: 'badge--blue', color: 'var(--info)' },
  { key: 'threats', title: 'Threats', badge: 'badge--amber', color: 'var(--warning)' },
];

export default function Competitors() {
  const { activeBusiness, backendStatus } = useAuth();
  const toast = useToast();
  const bid = activeBusiness?.id;
  const aiReady = Boolean(backendStatus?.gemini_configured);

  const [rows, setRows] = useState([{ ...EMPTY_ROW }]);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  const setCell = (idx, key, value) => {
    setRows((list) => list.map((r, i) => (i === idx ? { ...r, [key]: value } : r)));
  };

  const addRow = () => {
    if (rows.length >= 10) return;
    setRows((list) => [...list, { ...EMPTY_ROW }]);
  };

  const removeRow = (idx) => {
    setRows((list) => (list.length === 1 ? list : list.filter((_, i) => i !== idx)));
  };

  const analyse = async () => {
    setTried(true);
    const competitors = rows
      .filter((r) => r.name.trim())
      .map((r) => ({
        name: r.name.trim(),
        category: r.category.trim() || undefined,
        price:
          r.price !== '' && !Number.isNaN(Number(r.price)) && Number(r.price) >= 0
            ? Number(r.price)
            : undefined,
        description: r.description.trim() || undefined,
        offers: r.offers.trim() || undefined,
        reviews: r.reviews.trim() || undefined,
      }));

    if (competitors.length === 0) {
      toast.error('Add at least one competitor with a name');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const res = await api.post('/recommendations/competitor-analysis', {
        business_id: bid,
        competitors,
      });
      setResult(res);
      if (res.generated_by === 'rules') {
        toast.info('Gemini is not configured — showing a rule-based analysis');
      } else {
        toast.success('Analysis ready');
      }
    } catch (err) {
      setError(err);
      toast.fromError(err, 'Could not run the analysis');
    } finally {
      setBusy(false);
    }
  };

  /* --------------------------------------------------------------- guard */
  if (!bid) {
    return (
      <EmptyState
        icon="◍"
        title="Set up your business first"
        message="Competitor analysis compares your own product prices with the notes you enter."
        action={
          <Link to="/app/business" className="btn btn--primary">
            Create business profile
          </Link>
        }
      />
    );
  }

  const baseline = result?.baseline;
  const swot = result?.swot;
  const gap = baseline?.price_gap;

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <h1>Competitor intel</h1>
          <p>
            Type in what you know about competing shops and products — get a clear SWOT-style
            read on where you stand.
          </p>
        </div>
        <div className="page-head__actions">
          <Link to="/app/pricing" className="btn btn--secondary">₹ Pricing assistant</Link>
        </div>
      </div>

      <div className="alert alert--info mb-3" role="note">
        <div>
          <strong>You are in control of the data</strong>
          This analysis uses <em>only</em> what you type in below. It never fetches, accesses or
          invents private competitor data, prices, reviews or market share — if you do not enter
          it, it is not analysed. Your own product prices come from your product list.
        </div>
      </div>

      {!aiReady && (
        <div className="alert alert--warning mb-3" role="alert">
          <div>
            <strong>AI features are paused</strong>
            Add <code>GEMINI_API_KEY</code> to your environment and restart the server
            to get an AI-written SWOT built from your notes. Without it you will see a
            rule-based analysis of the same notes, clearly labelled below.
          </div>
        </div>
      )}

      <section className="card mb-3">
        <div className="card__header">
          <div>
            <h2 className="card__title">Your competitor notes</h2>
            <p className="card__subtitle">
              Up to 10 competitors. Only the name is required — the more you add, the sharper
              the analysis.
            </p>
          </div>
          <span className="badge badge--grey">{rows.length} / 10</span>
        </div>

        {rows.map((row, idx) => (
          <div
            key={idx}
            style={{
              border: '1px solid var(--cream-300)',
              borderRadius: 12,
              padding: '0.9rem 1rem',
              marginBottom: '0.85rem',
              background: 'var(--cream-100)',
            }}
          >
            <div className="flex-between mb-1">
              <strong className="small">Competitor {idx + 1}</strong>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => removeRow(idx)}
                disabled={rows.length === 1}
              >
                Remove
              </button>
            </div>

            <div className="form-row">
              <div className="field mb-0">
                <label className="field__label" htmlFor={`comp-name-${idx}`}>Name *</label>
                <input
                  id={`comp-name-${idx}`}
                  className={`input${tried && !row.name.trim() ? ' input--error' : ''}`}
                  value={row.name}
                  onChange={(e) => setCell(idx, 'name', e.target.value)}
                  placeholder="e.g. Sharma Namkeen Bhandar"
                />
                {tried && !row.name.trim() && (
                  <p className="field__error">A name is required to analyse this row.</p>
                )}
              </div>
              <div className="field mb-0">
                <label className="field__label" htmlFor={`comp-cat-${idx}`}>Category</label>
                <input
                  id={`comp-cat-${idx}`}
                  className="input"
                  value={row.category}
                  onChange={(e) => setCell(idx, 'category', e.target.value)}
                  placeholder="e.g. Pickles & papad"
                />
              </div>
              <div className="field mb-0">
                <label className="field__label" htmlFor={`comp-price-${idx}`}>Typical price (₹)</label>
                <input
                  id={`comp-price-${idx}`}
                  className="input"
                  type="number"
                  min="0"
                  step="0.01"
                  value={row.price}
                  onChange={(e) => setCell(idx, 'price', e.target.value)}
                  placeholder="e.g. 250"
                />
              </div>
            </div>

            <div className="form-row mt-1">
              <div className="field mb-0">
                <label className="field__label" htmlFor={`comp-desc-${idx}`}>Description</label>
                <textarea
                  id={`comp-desc-${idx}`}
                  className="textarea"
                  rows={2}
                  value={row.description}
                  onChange={(e) => setCell(idx, 'description', e.target.value)}
                  placeholder="What they sell, how they position themselves"
                />
              </div>
              <div className="field mb-0">
                <label className="field__label" htmlFor={`comp-offers-${idx}`}>Offers you have seen</label>
                <textarea
                  id={`comp-offers-${idx}`}
                  className="textarea"
                  rows={2}
                  value={row.offers}
                  onChange={(e) => setCell(idx, 'offers', e.target.value)}
                  placeholder="e.g. Buy 2 get 1 free, free delivery above ₹499"
                />
              </div>
              <div className="field mb-0">
                <label className="field__label" htmlFor={`comp-reviews-${idx}`}>Reviews / feedback</label>
                <textarea
                  id={`comp-reviews-${idx}`}
                  className="textarea"
                  rows={2}
                  value={row.reviews}
                  onChange={(e) => setCell(idx, 'reviews', e.target.value)}
                  placeholder="What customers say about them, as far as you know"
                />
              </div>
            </div>
          </div>
        ))}

        <div className="flex gap-1 wrap">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={addRow}
            disabled={rows.length >= 10}
          >
            + Add competitor
          </button>
          <button type="button" className="btn btn--primary" onClick={analyse} disabled={busy}>
            {busy && <span className="btn__spinner" aria-hidden="true" />}
            {result ? 'Re-analyse' : 'Analyse'}
          </button>
        </div>

        {rows.length >= 10 && (
          <p className="field__hint">Maximum of 10 competitors reached.</p>
        )}

        {error && (
          <div className="alert alert--error mt-2" role="alert">
            {error.message}
          </div>
        )}
      </section>

      {busy && (
        <div className="flex-center mb-3">
          <div className="spinner" aria-hidden="true" />
          <span className="muted small">Comparing your notes…</span>
        </div>
      )}

      {result && !busy && (
        <>
          <div className="flex-center gap-1 wrap mb-2">
            <span className={`badge ${result.generated_by === 'gemini' ? 'badge--blue' : 'badge--grey'}`}>
              {result.generated_by === 'gemini' ? 'AI analysis' : 'Rule-based analysis'}
            </span>
            <span className="tiny muted">
              Based on the {baseline?.competitor_count ?? rows.filter((r) => r.name.trim()).length}{' '}
              competitor note(s) you entered.
            </span>
          </div>

          {result.generated_by === 'rules' && (
            <div className="alert alert--warning mb-3" role="alert">
              <div>
                <strong>Gemini is not configured</strong>
                {result.note ||
                  ' Configure GEMINI_API_KEY in your environment for an AI-written SWOT of your notes. The baseline below is computed from your data either way.'}
              </div>
            </div>
          )}

          <div className="grid grid--4 mb-3">
            <StatCard
              label="Your avg. price"
              value={inr(baseline?.own_avg_price)}
              sub="From your product list"
            />
            <StatCard
              label="Competitor avg. price"
              value={inr(baseline?.competitor_avg_price)}
              sub={`Across ${baseline?.competitor_count ?? 0} note(s)`}
            />
            <StatCard
              label="Price position"
              value={baseline?.price_position || 'Not enough data'}
              sub={
                baseline?.price_position
                  ? 'Compared with the competitor average'
                  : 'Add prices on both sides to compute this'
              }
            />
            <StatCard
              label="Price gap"
              value={
                gap === undefined || gap === null
                  ? '—'
                  : `${gap > 0 ? '+' : gap < 0 ? '−' : ''}${inr(Math.abs(Number(gap)))}`
              }
              sub={
                gap > 0
                  ? 'You are above the competitor average'
                  : gap < 0
                    ? 'You are below the competitor average'
                    : 'Same as the competitor average'
              }
              alert={Boolean(gap > 0)}
            />
          </div>

          <div className="grid grid--2 mb-3">
            {SWOT_SECTIONS.map((s) => (
              <section
                key={s.key}
                className="card"
                style={{ borderLeft: `4px solid ${s.color}` }}
              >
                <div className="card__header">
                  <span className={`badge ${s.badge}`}>{s.title}</span>
                </div>
                {(swot?.[s.key] || []).length === 0 ? (
                  <p className="small muted mb-0">Nothing noted for this section.</p>
                ) : (
                  <ul style={{ margin: 0, paddingLeft: 18 }}>
                    {(swot?.[s.key] || []).map((item, i) => (
                      <li key={i} className="small">{item}</li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>

          {swot?.positioning_advice && (
            <section className="card mb-3">
              <div className="card__header">
                <h2 className="card__title">Positioning advice</h2>
              </div>
              <p className="small mb-0" style={{ whiteSpace: 'pre-wrap' }}>
                {swot.positioning_advice}
              </p>
            </section>
          )}

          {(swot?.recommended_actions || []).length > 0 && (
            <section className="card mb-3">
              <div className="card__header">
                <h2 className="card__title">Recommended actions</h2>
              </div>
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {swot.recommended_actions.map((a, i) => (
                  <li key={i} className="small">{a}</li>
                ))}
              </ul>
            </section>
          )}

          {swot?.note && (
            <p className="muted tiny">{swot.note}</p>
          )}

          <p className="tiny muted">
            Analysis of what you supplied only — no competitor facts are invented, and no
            commercial outcome is guaranteed. Keep your notes up to date for a better read.
          </p>
        </>
      )}

      {!result && !busy && (
        <p className="muted small">
          Your SWOT-style analysis will appear here once you press “Analyse”.
        </p>
      )}
    </>
  );
}
