import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import useApi from '../hooks/useApi';
import api from '../services/api';
import EmptyState from '../components/EmptyState';
import StatCard from '../components/StatCard';
import ConfirmDialog from '../components/ConfirmDialog';

const num = (n) => Number(n || 0).toLocaleString('en-IN');

const STATUS_TABS = ['All', 'Pending', 'Approved', 'Rejected'];

const STATUS_BADGE = {
  Pending: 'badge--amber',
  Approved: 'badge--green',
  Rejected: 'badge--red',
};

const PRIORITY_BADGE = {
  high: 'badge--red',
  medium: 'badge--amber',
  low: 'badge--blue',
};

const PRIORITY_LABEL = { high: 'High priority', medium: 'Medium priority', low: 'Low priority' };

const fmtDate = (d) => {
  if (!d) return '—';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return String(d);
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

function Stars({ rating }) {
  const r = Math.round(Math.max(0, Math.min(5, Number(rating) || 0)));
  return (
    <span
      aria-label={`${r} out of 5 stars`}
      style={{ color: '#e0a458', letterSpacing: '0.08em', fontSize: '0.95rem' }}
    >
      {'★'.repeat(r)}
      {'☆'.repeat(5 - r)}
    </span>
  );
}

export default function Reviews() {
  const { activeBusiness } = useAuth();
  const toast = useToast();
  const bid = activeBusiness?.id;

  const reviewsApi = useApi(
    bid ? '/customers/reviews' : null,
    { business_id: bid },
    { enabled: Boolean(bid) }
  );
  const productsApi = useApi(
    bid ? '/products' : null,
    { business_id: bid },
    { enabled: Boolean(bid) }
  );

  const [status, setStatus] = useState('All');
  const [productId, setProductId] = useState('');
  const [analysis, setAnalysis] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const reviews = reviewsApi.data || [];
  const products = productsApi.data || [];

  const counts = useMemo(() => {
    const c = { All: reviews.length, Pending: 0, Approved: 0, Rejected: 0 };
    reviews.forEach((r) => {
      if (c[r.status] !== undefined) c[r.status] += 1;
    });
    return c;
  }, [reviews]);

  const filtered = useMemo(
    () =>
      reviews.filter(
        (r) =>
          (status === 'All' || r.status === status) && (!productId || r.product_id === productId)
      ),
    [reviews, status, productId]
  );

  const productName = (id) => {
    if (!id) return '—';
    const p = products.find((x) => x.id === id);
    return p ? p.name : `#${String(id).slice(0, 6)}`;
  };

  const moderate = async (review, next) => {
    setBusyId(review.id);
    try {
      await api.patch(`/customers/reviews/${review.id}`, { status: next });
      toast.success(`Review ${next.toLowerCase()}`);
      await reviewsApi.refetch();
    } catch (err) {
      toast.fromError(err, 'Could not update review');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await api.del(`/customers/reviews/${deleteTarget.id}`);
    toast.success('Review deleted');
    setDeleteTarget(null);
    await reviewsApi.refetch();
  };

  const runAnalyze = async () => {
    setAnalyzing(true);
    try {
      const body = { business_id: bid };
      if (productId) body.product_id = productId;
      const res = await api.post('/customers/reviews/analyze', body);
      setAnalysis(res);
      toast.success('Review analysis ready');
    } catch (err) {
      toast.fromError(err, 'Could not analyse reviews');
    } finally {
      setAnalyzing(false);
    }
  };

  if (!bid) {
    return (
      <EmptyState
        icon="★"
        title="Set up your business first"
        message="Reviews belong to products in your business profile, so we need that first."
        action={
          <Link to="/app/business" className="btn btn--primary">
            Create business profile
          </Link>
        }
      />
    );
  }

  const summary = analysis?.summary;
  const recommendations = analysis?.recommendations || [];
  const dist = summary?.rating_distribution || {};
  const distCounts = [5, 4, 3, 2, 1].map((star) => Number(dist[String(star)] || 0));
  const distMax = Math.max(1, ...distCounts);
  const hasSummary = summary && Number(summary.total || 0) > 0;

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <h1>Customer reviews</h1>
          <p>
            {activeBusiness.name} · {num(reviews.length)} reviews recorded
          </p>
        </div>
        <div className="page-head__actions">
          <button
            type="button"
            className="btn btn--primary"
            onClick={runAnalyze}
            disabled={analyzing || reviews.length === 0}
          >
            {analyzing && <span className="btn__spinner" aria-hidden="true" />}
            {analyzing ? 'Analysing…' : 'Analyze reviews'}
          </button>
        </div>
      </div>

      <div className="tabs" role="tablist" aria-label="Review status">
        {STATUS_TABS.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={status === t}
            className={`tab${status === t ? ' active' : ''}`}
            onClick={() => setStatus(t)}
          >
            {t} ({num(counts[t] || 0)})
          </button>
        ))}
      </div>

      {reviewsApi.error && (
        <div className="alert alert--error mb-3" role="alert">
          <strong>Could not load reviews</strong>
          {reviewsApi.error.message}
          <div className="mt-2">
            <button
              type="button"
              className="btn btn--sm btn--secondary"
              onClick={() => reviewsApi.refetch()}
            >
              Try again
            </button>
          </div>
        </div>
      )}

      <div className="grid grid--2">
        <section className="card">
          <div className="card__header">
            <div>
              <h2 className="card__title">
                {status === 'All' ? 'All reviews' : `${status} reviews`}
              </h2>
              <p className="card__subtitle">
                {num(filtered.length)} shown
                {productId ? ` · ${productName(productId)}` : ''}
              </p>
            </div>
            <Link to="/app/products" className="btn btn--ghost btn--sm">
              Products →
            </Link>
          </div>

          {reviewsApi.loading && (
            <div className="grid" style={{ gap: '0.75rem' }}>
              {[1, 2, 3].map((i) => (
                <div key={i} className="skeleton" style={{ height: 96 }} />
              ))}
            </div>
          )}

          {!reviewsApi.loading && reviews.length === 0 && (
            <EmptyState
              icon="★"
              title="No reviews yet"
              message="Reviews appear here as customers rate your products — you can also add one manually from a customer's order."
              action={
                <Link to="/app/customers" className="btn btn--secondary">
                  Go to customers
                </Link>
              }
            />
          )}

          {!reviewsApi.loading && reviews.length > 0 && filtered.length === 0 && (
            <EmptyState
              icon="⌕"
              title="Nothing matches this filter"
              message="Try another status tab, or clear the product filter to see every review."
              action={
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={() => {
                    setStatus('All');
                    setProductId('');
                  }}
                >
                  Clear filters
                </button>
              }
            />
          )}

          {!reviewsApi.loading &&
            filtered.map((r) => (
              <article
                key={r.id}
                className="mb-2"
                style={{ paddingBottom: '0.9rem', borderBottom: '1px solid var(--cream-200)' }}
              >
                <div className="flex-between" style={{ marginBottom: 4 }}>
                  <div className="flex-center gap-1">
                    <Stars rating={r.rating} />
                    <strong className="small">{r.title || 'Untitled review'}</strong>
                  </div>
                  <span className={`badge ${STATUS_BADGE[r.status] || 'badge--grey'}`}>
                    {r.status}
                  </span>
                </div>

                <p className="small" style={{ margin: '0 0 0.4rem' }}>
                  {r.comment || '—'}
                </p>

                <div className="tiny muted mb-2">
                  {productName(r.product_id)} · {fmtDate(r.created_at)}
                  {r.is_verified_purchase ? ' · verified purchase' : ''}
                </div>

                <div className="flex gap-1">
                  {r.status !== 'Approved' && (
                    <button
                      type="button"
                      className="btn btn--sm btn--primary"
                      disabled={busyId === r.id}
                      onClick={() => moderate(r, 'Approved')}
                    >
                      Approve
                    </button>
                  )}
                  {r.status !== 'Rejected' && (
                    <button
                      type="button"
                      className="btn btn--sm btn--secondary"
                      disabled={busyId === r.id}
                      onClick={() => moderate(r, 'Rejected')}
                    >
                      Reject
                    </button>
                  )}
                  {r.status === 'Pending' && (
                    <span className="tiny muted" style={{ alignSelf: 'center' }}>
                      Awaiting moderation
                    </span>
                  )}
                  <button
                    type="button"
                    className="btn btn--sm btn--danger"
                    onClick={() => setDeleteTarget(r)}
                  >
                    Delete
                  </button>
                </div>
              </article>
            ))}
        </section>

        <section className="card">
          <div className="card__header">
            <div>
              <h2 className="card__title">Review analysis</h2>
              <p className="card__subtitle">
                Grounded in approved reviews only — nothing is invented
              </p>
            </div>
          </div>

          <div className="field">
            <label className="field__label" htmlFor="rev-product">
              Product filter
            </label>
            <select
              id="rev-product"
              className="select"
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
            >
              <option value="">All products</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <div className="field__hint">
              Applies to the review list and to the next analysis run.
            </div>
          </div>

          <button
            type="button"
            className="btn btn--primary btn--block"
            onClick={runAnalyze}
            disabled={analyzing || reviews.length === 0}
          >
            {analyzing && <span className="btn__spinner" aria-hidden="true" />}
            {analyzing ? 'Analysing reviews…' : 'Analyze reviews'}
          </button>

          {analyzing && <div className="skeleton mt-3" style={{ height: 160 }} />}

          {!analyzing && !analysis && (
            <p className="muted small mt-3 mb-0">
              Press <strong>Analyze reviews</strong> to get an average rating, rating breakdown,
              recurring themes, complaints and concrete recommendations.
            </p>
          )}

          {!analyzing && analysis && !hasSummary && (
            <div className="alert alert--info mt-3" role="alert">
              {summary?.message || 'No approved reviews to analyse yet.'}
            </div>
          )}

          {!analyzing && analysis && hasSummary && (
            <>
              <div className="grid grid--3 mt-2">
                <StatCard
                  label="Average rating"
                  value={`${Number(summary.average_rating || 0).toFixed(2)} ★`}
                  sub={`${num(summary.total)} reviews analysed`}
                />
                <StatCard
                  label="Positive"
                  value={num(summary.positive_count)}
                  sub="4–5 star reviews"
                />
                <StatCard
                  label="Negative"
                  value={num(summary.negative_count)}
                  sub="1–2 star reviews"
                  alert={Number(summary.negative_count) > 0}
                />
              </div>

              <h3 className="card__title mt-3">Rating distribution</h3>
              {[5, 4, 3, 2, 1].map((star) => {
                const count = Number(dist[String(star)] || 0);
                return (
                  <div key={star} className="mb-1">
                    <div className="flex-between tiny" style={{ marginBottom: 3 }}>
                      <span className="mono">{star} ★</span>
                      <span className="muted mono">{num(count)}</span>
                    </div>
                    <div className="progress">
                      <div
                        className="progress__bar"
                        style={{
                          width: `${count === 0 ? 0 : Math.max(6, (count / distMax) * 100)}%`,
                          background:
                            star >= 4
                              ? 'linear-gradient(90deg,#1f6f43,#5cbf85)'
                              : star === 3
                                ? 'linear-gradient(90deg,#e0a458,#f0c674)'
                                : 'linear-gradient(90deg,#a5311f,#e08a7d)',
                        }}
                      />
                    </div>
                  </div>
                );
              })}

              <div className="flex gap-2 mt-2 mb-2">
                <span className="badge badge--green">Neutral: {num(summary.neutral_count)}</span>
                <span className="badge badge--grey">Source: {summary.source || 'reviews'}</span>
              </div>

              {(summary.themes || []).length > 0 && (
                <>
                  <h3 className="card__title mt-3">Themes customers mention</h3>
                  <div className="flex gap-1 wrap mb-2">
                    {summary.themes.map((t) => (
                      <span key={t.theme} className="badge badge--blue">
                        {t.theme} · {num(t.mentions)} mentions
                      </span>
                    ))}
                  </div>
                </>
              )}

              {(summary.complaints || []).length > 0 && (
                <>
                  <h3 className="card__title mt-3">Complaints to fix</h3>
                  <div className="grid" style={{ gap: '0.5rem' }}>
                    {summary.complaints.map((c, i) => (
                      <div
                        key={`${c.product_id || 'x'}-${i}`}
                        className="alert alert--warning"
                        role="alert"
                      >
                        <div>
                          <strong>
                            {c.rating} ★ {c.product_id ? `· ${productName(c.product_id)}` : ''}
                          </strong>
                          {c.comment}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {(summary.requested_products || []).length > 0 && (
                <>
                  <h3 className="card__title mt-3">Products customers ask for</h3>
                  <ul className="small muted" style={{ paddingLeft: '1.1rem', marginTop: 0 }}>
                    {summary.requested_products.map((req, i) => (
                      <li key={i}>{req}</li>
                    ))}
                  </ul>
                </>
              )}

              <h3 className="card__title mt-3">Recommendations</h3>
              {recommendations.length === 0 && (
                <p className="muted small mb-0">
                  No recommendations for this filter yet — approve more reviews to unlock them.
                </p>
              )}
              <div className="grid" style={{ gap: '0.7rem' }}>
                {recommendations.map((rec, i) => (
                  <div
                    key={i}
                    style={{
                      paddingLeft: '0.8rem',
                      borderLeft: '3px solid var(--green-400)',
                      background: 'var(--cream-100)',
                      borderRadius: 'var(--r-sm)',
                      padding: '0.6rem 0.8rem',
                    }}
                  >
                    <div className="flex-between" style={{ marginBottom: 2 }}>
                      <strong className="small">{rec.title}</strong>
                      <span className={`badge ${PRIORITY_BADGE[rec.priority] || 'badge--blue'}`}>
                        {PRIORITY_LABEL[rec.priority] || rec.priority}
                      </span>
                    </div>
                    <p className="tiny muted" style={{ margin: 0 }}>
                      {rec.body}
                    </p>
                    {rec.source && <div className="tiny muted mt-1">Source: {rec.source}</div>}
                  </div>
                ))}
              </div>

              {summary.note && (
                <p className="muted small mt-3 mb-0">{summary.note}</p>
              )}
            </>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete this review?"
        message={
          deleteTarget
            ? `This permanently removes the ${deleteTarget.rating} ★ review “${
                deleteTarget.title || deleteTarget.comment || ''
              }” and cannot be undone.`
            : 'This cannot be undone.'
        }
        confirmLabel="Delete review"
        danger
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}
