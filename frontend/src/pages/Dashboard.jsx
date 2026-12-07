import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import useApi from '../hooks/useApi';
import StatCard from '../components/StatCard';
import EmptyState from '../components/EmptyState';

const inr = (n) =>
  '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });

export default function Dashboard() {
  const { activeBusiness, profile, backendStatus } = useAuth();
  const bid = activeBusiness?.id;

  const { data: dash, loading, error } = useApi(
    bid ? '/analytics/dashboard' : null,
    { business_id: bid, days: 90 },
    { enabled: Boolean(bid) }
  );

  const { data: insights } = useApi(
    bid ? '/analytics/insights' : null,
    { business_id: bid },
    { enabled: Boolean(bid) }
  );

  const { data: recos } = useApi(
    bid ? '/recommendations' : null,
    { business_id: bid },
    { enabled: Boolean(bid) }
  );

  const { data: orders } = useApi(
    bid ? '/orders' : null,
    { business_id: bid, per_page: 6 },
    { enabled: Boolean(bid) }
  );

  const { data: alerts } = useApi('/products/alerts/low-stock');

  const s = dash?.summary;
  const firstName = (profile?.full_name || '').split(' ')[0];

  if (!bid) {
    return (
      <EmptyState
        icon="⌂"
        title="Set up your business first"
        message="Your dashboard needs a business profile so we can pull real sales, product and customer data."
        action={
          <Link to="/app/business" className="btn btn--primary">
            Create business profile
          </Link>
        }
      />
    );
  }

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <h1>{firstName ? `Hello, ${firstName}` : 'Dashboard'}</h1>
          <p>
            {activeBusiness.name}
            {activeBusiness.category ? ` · ${activeBusiness.category}` : ''}
          </p>
        </div>
        <div className="page-head__actions">
          <Link to="/app/marketing" className="btn btn--secondary">✎ Create marketing content</Link>
          <Link to="/app/orders" className="btn btn--primary">View orders</Link>
        </div>
      </div>

      {!backendStatus?.gemini_configured && (
        <div className="alert alert--warning mb-3" role="alert">
          <div>
            <strong>AI features are paused</strong>
            Add <code>GEMINI_API_KEY</code> to <code>backend/.env</code> and restart the server
            to enable the marketing assistant, campaign planner and bundle suggestions.
            Everything else works without it.
          </div>
        </div>
      )}

      {error && (
        <div className="alert alert--error mb-3" role="alert">
          {error.message}
        </div>
      )}

      <div className="grid grid--4 mb-3">
        <StatCard
          label="Revenue (90 days)"
          value={loading ? '…' : inr(s?.total_revenue)}
          count={s?.total_revenue}
          format={inr}
          sub={`${s?.total_orders ?? 0} orders`}
        />
        <StatCard
          label="Average order value"
          value={loading ? '…' : inr(s?.average_order_value)}
          count={s?.average_order_value}
          format={inr}
          sub="Across non-cancelled orders"
        />
        <StatCard
          label="Customers"
          value={loading ? '…' : (s?.total_customers ?? 0)}
          count={s?.total_customers}
          format={(v) => Math.round(v).toLocaleString('en-IN')}
          sub={`${s?.repeat_purchase_rate ?? 0}% repeat rate`}
        />
        <StatCard
          label="Est. gross profit"
          value={loading ? '…' : inr(s?.estimated_gross_profit)}
          count={s?.estimated_gross_profit}
          format={inr}
          sub="From recorded unit costs"
        />
      </div>

      <div className="grid grid--2">
        <section className="card">
          <div className="card__header">
            <div>
              <h2 className="card__title">Best sellers</h2>
              <p className="card__subtitle">Ranked by actual revenue recorded</p>
            </div>
            <Link to="/app/analytics" className="btn btn--ghost btn--sm">All analytics →</Link>
          </div>

          {loading && (
            <div className="grid" style={{ gap: '0.6rem' }}>
              {[1, 2, 3].map((i) => (
                <div key={i} className="skeleton" style={{ height: 44 }} />
              ))}
            </div>
          )}

          {!loading && (dash?.best_sellers || []).length === 0 && (
            <p className="muted small mb-0">
              No sales recorded yet. Sales appear here as soon as orders are placed.
            </p>
          )}

          {!loading &&
            (dash?.best_sellers || []).map((p, i) => {
              const max = dash.best_sellers[0].revenue || 1;
              return (
                <div key={p.name} className="mb-2">
                  <div className="flex-between small" style={{ marginBottom: 4 }}>
                    <span style={{ fontWeight: 600 }}>
                      {i + 1}. {p.name}
                    </span>
                    <span className="mono muted">
                      {inr(p.revenue)} · {p.qty} sold
                    </span>
                  </div>
                  <div className="progress">
                    <div
                      className="progress__bar"
                      style={{ width: `${Math.max(6, (p.revenue / max) * 100)}%` }}
                    />
                  </div>
                </div>
              );
            })}
        </section>

        <section className="card">
          <div className="card__header">
            <div>
              <h2 className="card__title">What to do next</h2>
              <p className="card__subtitle">Computed from your real data</p>
            </div>
          </div>

          {(insights || []).length === 0 && (
            <p className="muted small mb-0">Insights appear once there is enough order data.</p>
          )}

          <div className="grid" style={{ gap: '0.75rem' }}>
            {(insights || []).map((ins, i) => (
              <div
                key={i}
                className={`alert alert--${
                  ins.priority === 'high' ? 'warning' : ins.priority === 'medium' ? 'info' : 'success'
                }`}
              >
                <div>
                  <strong>{ins.title}</strong>
                  {ins.body}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {(alerts?.low_stock?.length > 0 || alerts?.out_of_stock?.length > 0) && (
        <section className="card mt-3">
          <div className="card__header">
            <div>
              <h2 className="card__title">Stock alerts</h2>
              <p className="card__subtitle">Restock before promoting these items</p>
            </div>
            <Link to="/app/products" className="btn btn--secondary btn--sm">Manage stock</Link>
          </div>
          <div className="flex gap-1 wrap">
            {(alerts.out_of_stock || []).map((p) => (
              <span key={`o-${p.id}`} className="badge badge--red">● Out: {p.name}</span>
            ))}
            {(alerts.low_stock || []).map((p) => (
              <span key={`l-${p.id}`} className="badge badge--amber">
                ● Low: {p.name} ({p.stock})
              </span>
            ))}
          </div>
        </section>
      )}

      <div className="grid grid--2 mt-3">
        <section className="card">
          <div className="card__header">
            <div>
              <h2 className="card__title">Recent orders</h2>
              <p className="card__subtitle">Latest activity in your store</p>
            </div>
            <Link to="/app/orders" className="btn btn--ghost btn--sm">All orders →</Link>
          </div>

          {(orders || []).length === 0 && (
            <p className="muted small mb-0">No orders yet.</p>
          )}

          {(orders || []).map((o) => (
            <div key={o.id} className="flex-between mb-1" style={{ paddingBottom: 8, borderBottom: '1px solid var(--cream-200)' }}>
              <div>
                <strong className="small">{o.order_number}</strong>
                <div className="tiny muted">{o.customer_name} · {new Date(o.placed_at).toLocaleDateString('en-IN')}</div>
              </div>
              <div className="right">
                <strong className="small mono">{inr(o.total)}</strong>
                <div>
                  <StatusBadge status={o.status} />
                </div>
              </div>
            </div>
          ))}
        </section>

        <section className="card">
          <div className="card__header">
            <div>
              <h2 className="card__title">Recommendations</h2>
              <p className="card__subtitle">Suggestions waiting for you</p>
            </div>
          </div>

          {(recos || []).length === 0 && (
            <p className="muted small mb-0">
              No recommendations right now. Add products and orders to unlock suggestions.
            </p>
          )}

          <div className="grid" style={{ gap: '0.7rem' }}>
            {(recos || []).slice(0, 4).map((r) => (
              <div key={r.id} style={{ paddingLeft: 10, borderLeft: '3px solid var(--green-400)' }}>
                <strong className="small">{r.title}</strong>
                <p className="tiny muted" style={{ margin: '2px 0 0' }}>{r.body}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}

export function StatusBadge({ status }) {
  const map = {
    Pending: 'badge--amber',
    Confirmed: 'badge--blue',
    Preparing: 'badge--blue',
    Shipped: 'badge--grey',
    Delivered: 'badge--green',
    Cancelled: 'badge--red',
    Active: 'badge--green',
    Paused: 'badge--amber',
    Completed: 'badge--grey',
    Draft: 'badge--grey',
    Approved: 'badge--green',
    Rejected: 'badge--red',
    Suggested: 'badge--blue',
    Inactive: 'badge--grey',
    Paid: 'badge--green',
    Refunded: 'badge--red',
    Failed: 'badge--red',
  };
  return <span className={`badge ${map[status] || 'badge--grey'}`}>{status}</span>;
}
