import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import useApi from '../hooks/useApi';
import api from '../services/api';
import StatCard from '../components/StatCard';
import EmptyState from '../components/EmptyState';
import Modal from '../components/Modal';
import HomemadeProductVisual from '../components/HomemadeProductVisual';

const inr = (n) =>
  '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });

const RANGES = [30, 90, 180, 365];
const ORDER_STEPS = ['Pending', 'Confirmed', 'Preparing', 'Shipped', 'Delivered'];

const fmtMonth = (m) => {
  if (!m) return '';
  const d = new Date(`${m}-01T00:00:00`);
  if (Number.isNaN(d.getTime())) return m;
  return d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
};

function insightDestination(ins) {
  const hay = `${ins?.type || ''} ${ins?.title || ''} ${ins?.body || ''}`.toLowerCase();
  if (hay.includes('stock') || hay.includes('restock') || hay.includes('product')) {
    return { to: '/app/products', label: 'Open products' };
  }
  if (hay.includes('bundle') || hay.includes('combo')) {
    return { to: '/app/bundles', label: 'Build bundle' };
  }
  if (hay.includes('campaign') || hay.includes('festival') || hay.includes('market')) {
    return { to: '/app/campaigns', label: 'Plan campaign' };
  }
  if (hay.includes('customer') || hay.includes('repeat') || hay.includes('loyalty')) {
    return { to: '/app/customers', label: 'View customers' };
  }
  if (hay.includes('price') || hay.includes('margin') || hay.includes('profit')) {
    return { to: '/app/pricing', label: 'Check pricing' };
  }
  return { to: '/app/orders', label: 'Review orders' };
}

export default function Dashboard() {
  const { activeBusiness, profile, backendStatus } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const bid = activeBusiness?.id;

  const [days, setDays] = useState(90);
  const [chartMetric, setChartMetric] = useState('revenue'); // 'revenue' | 'orders'
  const [sellerSort, setSellerSort] = useState('revenue'); // 'revenue' | 'qty'
  const [orderFilter, setOrderFilter] = useState('all'); // 'all' | 'active' | 'delivered'
  const [recoFilter, setRecoFilter] = useState('pending'); // 'pending' | 'all'

  // Quick Restock modal state
  const [restockItem, setRestockItem] = useState(null);
  const [restockQty, setRestockQty] = useState('');
  const [restockBusy, setRestockBusy] = useState(false);

  // Order quick-inspect modal state
  const [inspectOrder, setInspectOrder] = useState(null);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);

  // Recommendation action state
  const [recoBusyId, setRecoBusyId] = useState(null);

  const dashApi = useApi(
    bid ? '/analytics/dashboard' : null,
    { business_id: bid, days },
    { enabled: Boolean(bid) }
  );
  const insightsApi = useApi(
    bid ? '/analytics/insights' : null,
    { business_id: bid },
    { enabled: Boolean(bid) }
  );
  const recosApi = useApi(
    bid ? '/recommendations' : null,
    { business_id: bid },
    { enabled: Boolean(bid) }
  );
  const ordersApi = useApi(
    bid ? '/orders' : null,
    { business_id: bid, per_page: 12 },
    { enabled: Boolean(bid) }
  );
  const productsApi = useApi(
    bid ? '/products' : null,
    { business_id: bid, per_page: 100 },
    { enabled: Boolean(bid) }
  );
  const alertsApi = useApi(
    bid ? '/products/alerts/low-stock' : null,
    null,
    { enabled: Boolean(bid) }
  );

  const dash = dashApi.data;
  const loading = dashApi.loading;
  const error = dashApi.error;
  const insights = insightsApi.data || [];
  const recos = recosApi.data || [];
  const orders = ordersApi.data || [];
  const alerts = alertsApi.data;

  const s = dash?.summary;
  const firstName = (profile?.full_name || '').split(' ')[0];

  const productByName = useMemo(() => {
    const map = new Map();
    for (const p of productsApi.data || []) {
      if (p?.name) map.set(p.name.trim().toLowerCase(), p);
    }
    return map;
  }, [productsApi.data]);

  const monthlySeries = useMemo(
    () =>
      (dash?.monthly_sales || []).map((m) => ({
        ...m,
        label: fmtMonth(m.month),
        revenue: Number(m.revenue || 0),
        orders: Number(m.orders || 0),
      })),
    [dash]
  );

  const sparkRevenue = useMemo(
    () => monthlySeries.map((m) => m.revenue),
    [monthlySeries]
  );
  const sparkAov = useMemo(
    () => monthlySeries.map((m) => (m.orders > 0 ? Math.round(m.revenue / m.orders) : 0)),
    [monthlySeries]
  );
  const sparkCustomers = useMemo(
    () => (dash?.customer_growth || []).map((c) => Number(c.customers || 0)),
    [dash]
  );

  const sortedSellers = useMemo(() => {
    const list = [...(dash?.best_sellers || [])];
    list.sort((a, b) =>
      sellerSort === 'qty'
        ? Number(b.qty || 0) - Number(a.qty || 0)
        : Number(b.revenue || 0) - Number(a.revenue || 0)
    );
    return list;
  }, [dash, sellerSort]);

  const filteredOrders = useMemo(() => {
    if (orderFilter === 'active') {
      return orders.filter((o) => !['Delivered', 'Cancelled'].includes(o.status));
    }
    if (orderFilter === 'delivered') {
      return orders.filter((o) => o.status === 'Delivered');
    }
    return orders;
  }, [orders, orderFilter]);

  const outOfStock = useMemo(
    () => (alerts?.out_of_stock || []).filter((p) => !bid || p.business_id === bid),
    [alerts, bid]
  );
  const lowStock = useMemo(
    () => (alerts?.low_stock || []).filter((p) => !bid || p.business_id === bid),
    [alerts, bid]
  );

  const visibleRecos = useMemo(() => {
    if (recoFilter === 'pending') {
      return recos.filter((r) => !r.status || r.status === 'new');
    }
    return recos;
  }, [recos, recoFilter]);

  const refreshAll = () => {
    dashApi.refetch();
    insightsApi.refetch();
    recosApi.refetch();
    ordersApi.refetch();
    productsApi.refetch();
    alertsApi.refetch();
  };

  const openRestock = (product) => {
    const current = Number(product.stock || 0);
    const suggested = Math.max(current + 10, Number(product.low_stock_threshold || 5) * 2, 10);
    setRestockItem(product);
    setRestockQty(String(suggested));
  };

  const submitRestock = async (e) => {
    e.preventDefault();
    if (!restockItem) return;
    const stockNum = Math.max(0, Math.round(Number(restockQty)));
    if (!Number.isFinite(stockNum)) {
      toast.error('Enter a valid stock quantity');
      return;
    }
    setRestockBusy(true);
    try {
      await api.put(`/products/${restockItem.id}`, { stock: stockNum });
      toast.success(`Updated ${restockItem.name} stock to ${stockNum}`);
      setRestockItem(null);
      alertsApi.refetch();
      productsApi.refetch();
      dashApi.refetch();
    } catch (err) {
      toast.error(err.message || 'Could not update stock');
    } finally {
      setRestockBusy(false);
    }
  };

  const openOrderModal = async (order) => {
    setInspectOrder(order);
    setInspectLoading(true);
    try {
      const detail = await api.get(`/orders/${order.id}`);
      setInspectOrder(detail);
    } catch {
      // Keep summary data if detail fails
    } finally {
      setInspectLoading(false);
    }
  };

  const updateOrderStatus = async (status) => {
    if (!inspectOrder) return;
    setStatusBusy(true);
    try {
      await api.patch(`/orders/${inspectOrder.id}/status`, { status });
      setInspectOrder((prev) => (prev ? { ...prev, status } : prev));
      toast.success(`Order ${inspectOrder.order_number} marked ${status}`);
      ordersApi.refetch();
      dashApi.refetch();
      alertsApi.refetch();
    } catch (err) {
      toast.error(err.message || 'Could not update order status');
    } finally {
      setStatusBusy(false);
    }
  };

  const updateRecommendation = async (recoId, status) => {
    setRecoBusyId(recoId);
    try {
      await api.patch(`/recommendations/${recoId}`, { status });
      toast.success(status === 'accepted' ? 'Recommendation accepted' : 'Recommendation dismissed');
      recosApi.refetch();
    } catch (err) {
      toast.error(err.message || 'Could not update recommendation');
    } finally {
      setRecoBusyId(null);
    }
  };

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
          <Link to="/app/marketing" className="btn btn--secondary">
            ✎ Create marketing content
          </Link>
          <Link to="/app/orders" className="btn btn--primary">
            View orders
          </Link>
        </div>
      </div>

      <div className="dash-toolbar">
        <div className="segmented" role="tablist" aria-label="Dashboard reporting window">
          {RANGES.map((d) => (
            <button
              key={d}
              type="button"
              role="tab"
              aria-selected={days === d}
              className={`segmented__btn${days === d ? ' is-active' : ''}`}
              onClick={() => setDays(d)}
            >
              {d}d
            </button>
          ))}
        </div>

        <button
          type="button"
          className="btn btn--ghost btn--sm"
          onClick={refreshAll}
          disabled={loading}
        >
          ↻ Refresh dashboard
        </button>
      </div>

      {!backendStatus?.gemini_configured && (
        <div className="alert alert--warning mb-3" role="alert">
          <div>
            <strong>AI features are paused</strong>
            Add <code>GEMINI_API_KEY</code> to your environment and restart the server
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
          label={`Revenue (${days} days)`}
          value={loading ? '…' : inr(s?.total_revenue)}
          count={s?.total_revenue}
          format={inr}
          sub={`${s?.total_orders ?? 0} orders`}
          spark={sparkRevenue}
          to="/app/analytics"
          hint="Open detailed sales analytics"
        />
        <StatCard
          label="Average order value"
          value={loading ? '…' : inr(s?.average_order_value)}
          count={s?.average_order_value}
          format={inr}
          sub="Across non-cancelled orders"
          spark={sparkAov}
          to="/app/orders"
          hint="Inspect customer orders"
        />
        <StatCard
          label="Customers"
          value={loading ? '…' : (s?.total_customers ?? 0)}
          count={s?.total_customers}
          format={(v) => Math.round(v).toLocaleString('en-IN')}
          sub={`${s?.repeat_purchase_rate ?? 0}% repeat rate`}
          spark={sparkCustomers}
          to="/app/customers"
          hint="View customer directory"
        />
        <StatCard
          label="Est. gross profit"
          value={loading ? '…' : inr(s?.estimated_gross_profit)}
          count={s?.estimated_gross_profit}
          format={inr}
          sub="From recorded unit costs"
          to="/app/pricing"
          hint="Open Pricing Assistant"
        />
      </div>

      <section className="card mb-3">
        <div className="card__header">
          <div>
            <h2 className="card__title">Store performance trend</h2>
            <p className="card__subtitle">
              Monthly {chartMetric === 'revenue' ? 'revenue' : 'order volume'} across the last {days} days
            </p>
          </div>
          <div className="flex-center gap-1">
            <div className="segmented" role="group" aria-label="Chart metric">
              <button
                type="button"
                className={`segmented__btn${chartMetric === 'revenue' ? ' is-active' : ''}`}
                onClick={() => setChartMetric('revenue')}
              >
                Revenue
              </button>
              <button
                type="button"
                className={`segmented__btn${chartMetric === 'orders' ? ' is-active' : ''}`}
                onClick={() => setChartMetric('orders')}
              >
                Orders
              </button>
            </div>
            <Link to="/app/analytics" className="btn btn--ghost btn--sm">
              Full analytics →
            </Link>
          </div>
        </div>

        {loading ? (
          <div className="skeleton" style={{ height: 220 }} />
        ) : monthlySeries.length === 0 ? (
          <p className="muted small mb-0">
            No monthly activity recorded yet for this window. Orders placed in your storefront appear here automatically.
          </p>
        ) : (
          <div style={{ width: '100%', height: 230 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlySeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="dashTrendFill" x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="5%"
                      stopColor={chartMetric === 'revenue' ? '#2a8551' : '#d68f2c'}
                      stopOpacity={0.34}
                    />
                    <stop
                      offset="95%"
                      stopColor={chartMetric === 'revenue' ? '#2a8551' : '#d68f2c'}
                      stopOpacity={0.02}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e6e2d8" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11 }}
                  tickFormatter={(v) =>
                    chartMetric === 'revenue' ? inr(v) : Number(v).toLocaleString('en-IN')
                  }
                />
                <Tooltip
                  formatter={(v) =>
                    chartMetric === 'revenue'
                      ? [inr(v), 'Revenue']
                      : [Number(v).toLocaleString('en-IN'), 'Orders']
                  }
                />
                <Area
                  type="monotone"
                  dataKey={chartMetric}
                  stroke={chartMetric === 'revenue' ? '#1f6f43' : '#b7791f'}
                  strokeWidth={2.4}
                  fill="url(#dashTrendFill)"
                  activeDot={{ r: 5 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      <div className="grid grid--2">
        <section className="card">
          <div className="card__header">
            <div>
              <h2 className="card__title">Best sellers</h2>
              <p className="card__subtitle">
                Ranked by {sellerSort === 'qty' ? 'units sold' : 'recorded revenue'}
              </p>
            </div>
            <div className="segmented" role="group" aria-label="Rank best sellers">
              <button
                type="button"
                className={`segmented__btn${sellerSort === 'revenue' ? ' is-active' : ''}`}
                onClick={() => setSellerSort('revenue')}
              >
                Revenue
              </button>
              <button
                type="button"
                className={`segmented__btn${sellerSort === 'qty' ? ' is-active' : ''}`}
                onClick={() => setSellerSort('qty')}
              >
                Units
              </button>
            </div>
          </div>

          {loading && (
            <div className="grid" style={{ gap: '0.6rem' }}>
              {[1, 2, 3].map((i) => (
                <div key={i} className="skeleton" style={{ height: 48 }} />
              ))}
            </div>
          )}

          {!loading && sortedSellers.length === 0 && (
            <p className="muted small mb-0">
              No sales recorded yet. Sales appear here as soon as orders are placed.
            </p>
          )}

          {!loading && sortedSellers.length > 0 && (
            <div className="grid" style={{ gap: '0.35rem' }}>
              {sortedSellers.map((p, i) => {
                const topVal =
                  sellerSort === 'qty'
                    ? Number(sortedSellers[0]?.qty || 1)
                    : Number(sortedSellers[0]?.revenue || 1);
                const val =
                  sellerSort === 'qty' ? Number(p.qty || 0) : Number(p.revenue || 0);
                const pct = Math.max(6, (val / Math.max(1, topVal)) * 100);
                const matched = productByName.get((p.name || '').trim().toLowerCase());

                return (
                  <button
                    key={p.name}
                    type="button"
                    className="dash-seller"
                    style={{ background: 'transparent', textAlign: 'left', cursor: 'pointer', width: '100%' }}
                    onClick={() => navigate('/app/products')}
                    title="Manage in Products"
                  >
                    <div className="dash-seller__thumb">
                      <HomemadeProductVisual
                        compact
                        src={matched?.image_url}
                        name={p.name}
                        categoryName={matched?.category_name}
                        tags={matched?.tags}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div className="flex-between small" style={{ marginBottom: 5 }}>
                        <span style={{ fontWeight: 600, color: 'var(--ink-900)' }}>
                          {i + 1}. {p.name}
                        </span>
                        <span className="mono muted">
                          {inr(p.revenue)} · {p.qty} sold
                        </span>
                      </div>
                      <div className="progress">
                        <div className="progress__bar" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="card">
          <div className="card__header">
            <div>
              <h2 className="card__title">What to do next</h2>
              <p className="card__subtitle">Actionable signals computed from your store data</p>
            </div>
          </div>

          {(insights || []).length === 0 && (
            <p className="muted small mb-0">Insights appear once there is enough order data.</p>
          )}

          <div className="grid" style={{ gap: '0.7rem' }}>
            {(insights || []).map((ins, i) => {
              const cta = insightDestination(ins);
              const dotColor =
                ins.priority === 'high'
                  ? 'var(--warning)'
                  : ins.priority === 'medium'
                    ? 'var(--info)'
                    : 'var(--green-600)';
              return (
                <div key={`${ins.title}-${i}`} className="dash-action-item">
                  <div style={{ minWidth: 0 }}>
                    <div className="flex-center gap-1" style={{ gap: '0.45rem', marginBottom: 3 }}>
                      <span className="dot" style={{ color: dotColor }} aria-hidden="true" />
                      <strong className="small" style={{ color: 'var(--ink-900)' }}>
                        {ins.title}
                      </strong>
                    </div>
                    <p className="tiny muted mb-0" style={{ lineHeight: 1.5 }}>
                      {ins.body}
                    </p>
                  </div>
                  <Link
                    to={cta.to}
                    className="btn btn--secondary btn--sm"
                    style={{ flexShrink: 0 }}
                  >
                    {cta.label}
                  </Link>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {(lowStock.length > 0 || outOfStock.length > 0) && (
        <section className="card mt-3">
          <div className="card__header">
            <div>
              <h2 className="card__title">Stock alerts</h2>
              <p className="card__subtitle">
                Click any item to restock immediately before promoting it
              </p>
            </div>
            <Link to="/app/products" className="btn btn--secondary btn--sm">
              All inventory
            </Link>
          </div>
          <div className="flex gap-1 wrap">
            {outOfStock.map((p) => (
              <button
                key={`o-${p.id}`}
                type="button"
                className="dash-stock-btn dash-stock-btn--out"
                onClick={() => openRestock(p)}
              >
                <span className="dot" aria-hidden="true" />
                <span>Out: {p.name}</span>
                <span className="tiny" style={{ opacity: 0.85 }}>· Restock</span>
              </button>
            ))}
            {lowStock.map((p) => (
              <button
                key={`l-${p.id}`}
                type="button"
                className="dash-stock-btn dash-stock-btn--low"
                onClick={() => openRestock(p)}
              >
                <span className="dot" aria-hidden="true" />
                <span>
                  Low: {p.name} (<span className="mono">{p.stock}</span>)
                </span>
                <span className="tiny" style={{ opacity: 0.85 }}>· Restock</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="grid grid--2 mt-3">
        <section className="card">
          <div className="card__header">
            <div>
              <h2 className="card__title">Recent orders</h2>
              <p className="card__subtitle">Click any order to inspect items or advance status</p>
            </div>
            <div className="segmented" role="group" aria-label="Filter recent orders">
              {[
                { id: 'all', label: 'All' },
                { id: 'active', label: 'Active' },
                { id: 'delivered', label: 'Delivered' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`segmented__btn${orderFilter === tab.id ? ' is-active' : ''}`}
                  onClick={() => setOrderFilter(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredOrders.length === 0 && (
            <p className="muted small mb-0">
              {orders.length === 0 ? 'No orders yet.' : 'No orders match this filter.'}
            </p>
          )}

          <div className="grid" style={{ gap: '0.35rem' }}>
            {filteredOrders.slice(0, 6).map((o) => (
              <button
                key={o.id}
                type="button"
                className="dash-row-btn"
                onClick={() => openOrderModal(o)}
              >
                <div>
                  <strong className="small" style={{ color: 'var(--ink-900)' }}>
                    {o.order_number}
                  </strong>
                  <div className="tiny muted">
                    {o.customer_name} · {new Date(o.placed_at).toLocaleDateString('en-IN')}
                  </div>
                </div>
                <div className="right">
                  <strong className="small mono" style={{ color: 'var(--ink-900)' }}>
                    {inr(o.total)}
                  </strong>
                  <div>
                    <StatusBadge status={o.status} />
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>

        <section className="card">
          <div className="card__header">
            <div>
              <h2 className="card__title">Recommendations</h2>
              <p className="card__subtitle">Accept or dismiss growth ideas for your store</p>
            </div>
            <div className="segmented" role="group" aria-label="Filter recommendations">
              <button
                type="button"
                className={`segmented__btn${recoFilter === 'pending' ? ' is-active' : ''}`}
                onClick={() => setRecoFilter('pending')}
              >
                Pending
              </button>
              <button
                type="button"
                className={`segmented__btn${recoFilter === 'all' ? ' is-active' : ''}`}
                onClick={() => setRecoFilter('all')}
              >
                All
              </button>
            </div>
          </div>

          {visibleRecos.length === 0 && (
            <p className="muted small mb-0">
              {recos.length === 0
                ? 'No recommendations right now. Add products and orders to unlock suggestions.'
                : 'No pending recommendations left — switch to All to review past decisions.'}
            </p>
          )}

          <div className="grid" style={{ gap: '0.7rem' }}>
            {visibleRecos.slice(0, 4).map((r) => {
              const busy = recoBusyId === r.id;
              const isNew = !r.status || r.status === 'new';
              return (
                <div key={r.id} className="dash-action-item">
                  <div style={{ minWidth: 0 }}>
                    <div className="flex-center gap-1" style={{ marginBottom: 3 }}>
                      <strong className="small" style={{ color: 'var(--ink-900)' }}>
                        {r.title}
                      </strong>
                      {!isNew && <StatusBadge status={r.status === 'accepted' ? 'Approved' : 'Inactive'} />}
                    </div>
                    <p className="tiny muted mb-0" style={{ lineHeight: 1.5 }}>
                      {r.body}
                    </p>
                  </div>
                  {isNew && (
                    <div className="flex-center gap-1" style={{ flexShrink: 0, flexWrap: 'nowrap' }}>
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        disabled={busy}
                        onClick={() => updateRecommendation(r.id, 'accepted')}
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        disabled={busy}
                        onClick={() => updateRecommendation(r.id, 'dismissed')}
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Quick Restock Modal */}
      <Modal
        open={Boolean(restockItem)}
        title={restockItem ? `Restock ${restockItem.name}` : 'Restock'}
        onClose={() => !restockBusy && setRestockItem(null)}
      >
        {restockItem && (
          <form onSubmit={submitRestock}>
            <div className="dash-action-item mb-2">
              <div>
                <div className="tiny muted">Current stock</div>
                <strong className="mono">{Number(restockItem.stock || 0)} units</strong>
              </div>
              <div className="right">
                <div className="tiny muted">Reorder alert threshold</div>
                <strong className="mono">{Number(restockItem.low_stock_threshold ?? 5)} units</strong>
              </div>
            </div>

            <div className="field">
              <label className="label" htmlFor="quick-restock-input">
                New total stock quantity
              </label>
              <input
                id="quick-restock-input"
                type="number"
                min="0"
                step="1"
                className="input"
                value={restockQty}
                onChange={(e) => setRestockQty(e.target.value)}
                required
              />
            </div>

            <div className="flex-center gap-1 mb-3">
              <span className="tiny muted">Quick add:</span>
              {[5, 10, 25].map((add) => (
                <button
                  key={add}
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() =>
                    setRestockQty(String(Number(restockItem.stock || 0) + add))
                  }
                >
                  +{add}
                </button>
              ))}
            </div>

            <div className="flex-between">
              <Link
                to="/app/products"
                className="btn btn--ghost btn--sm"
                onClick={() => setRestockItem(null)}
              >
                Edit full product details
              </Link>
              <div className="flex-center gap-1">
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => setRestockItem(null)}
                  disabled={restockBusy}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn--primary" disabled={restockBusy}>
                  {restockBusy ? 'Saving…' : 'Update stock'}
                </button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      {/* Order Quick-Inspect Modal */}
      <Modal
        open={Boolean(inspectOrder)}
        title={inspectOrder ? `Order ${inspectOrder.order_number}` : 'Order details'}
        onClose={() => !statusBusy && setInspectOrder(null)}
        wide
      >
        {inspectOrder && (
          <div>
            <div className="flex-between mb-2">
              <div>
                <strong style={{ fontSize: '1.05rem' }}>{inspectOrder.customer_name}</strong>
                <div className="small muted">
                  {inspectOrder.customer_email || inspectOrder.delivery_phone || 'Walk-in / direct'}
                  {inspectOrder.placed_at
                    ? ` · ${new Date(inspectOrder.placed_at).toLocaleString('en-IN')}`
                    : ''}
                </div>
              </div>
              <div className="right">
                <StatusBadge status={inspectOrder.status} />
                <div className="mono" style={{ fontWeight: 700, fontSize: '1.1rem', marginTop: 4 }}>
                  {inr(inspectOrder.total)}
                </div>
              </div>
            </div>

            {(inspectOrder.delivery_address || inspectOrder.delivery_city) && (
              <div className="dash-action-item mb-2">
                <div>
                  <div className="tiny muted">Delivery destination</div>
                  <div className="small">
                    {[inspectOrder.delivery_address, inspectOrder.delivery_city]
                      .filter(Boolean)
                      .join(', ')}
                  </div>
                </div>
                <div className="right">
                  <div className="tiny muted">Payment</div>
                  <div className="small">
                    {inspectOrder.payment_method || 'Direct'} · {inspectOrder.payment_status || 'Pending'}
                  </div>
                </div>
              </div>
            )}

            <div className="mb-3">
              <strong className="small">Order items</strong>
              {inspectLoading ? (
                <div className="skeleton mt-1" style={{ height: 72 }} />
              ) : (inspectOrder.items || []).length === 0 ? (
                <p className="tiny muted mt-1 mb-0">No line-item breakdown stored for this order.</p>
              ) : (
                <div className="table-wrap mt-1">
                  <table>
                    <thead>
                      <tr>
                        <th>Item</th>
                        <th className="th-num">Qty</th>
                        <th className="th-num">Unit price</th>
                        <th className="th-num">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {inspectOrder.items.map((it) => (
                        <tr key={it.id || it.product_name}>
                          <td>{it.product_name}</td>
                          <td className="td-num mono">{it.quantity}</td>
                          <td className="td-num mono">{inr(it.unit_price)}</td>
                          <td className="td-num mono">{inr(it.total_price)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div>
              <div className="tiny muted mb-1">Update fulfilment stage</div>
              <div className="flex-between">
                <div className="flex gap-1 wrap">
                  {ORDER_STEPS.map((step) => (
                    <button
                      key={step}
                      type="button"
                      className={`btn btn--sm ${
                        inspectOrder.status === step ? 'btn--primary' : 'btn--secondary'
                      }`}
                      disabled={statusBusy || inspectOrder.status === step}
                      onClick={() => updateOrderStatus(step)}
                    >
                      {step}
                    </button>
                  ))}
                  {inspectOrder.status !== 'Cancelled' && inspectOrder.status !== 'Delivered' && (
                    <button
                      type="button"
                      className="btn btn--danger btn--sm"
                      disabled={statusBusy}
                      onClick={() => updateOrderStatus('Cancelled')}
                    >
                      Cancel order
                    </button>
                  )}
                </div>

                <Link
                  to="/app/orders"
                  className="btn btn--ghost btn--sm"
                  onClick={() => setInspectOrder(null)}
                >
                  Open Orders page →
                </Link>
              </div>
            </div>
          </div>
        )}
      </Modal>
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
