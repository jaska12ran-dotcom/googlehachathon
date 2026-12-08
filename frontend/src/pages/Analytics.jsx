import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart,
  Bar,
  Line,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import useApi from '../hooks/useApi';
import StatCard from '../components/StatCard';
import EmptyState from '../components/EmptyState';
import { StatusBadge } from './Dashboard';

const inr = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const num = (n) => Number(n || 0).toLocaleString('en-IN');

const PALETTE = ['#2a8551', '#5cbf85', '#e0a458', '#6ba3c7', '#1f6f43'];
const RANGES = [30, 90, 180, 365];

const fmtMonth = (m) => {
  if (!m) return '';
  const d = new Date(`${m}-01T00:00:00`);
  if (Number.isNaN(d.getTime())) return m;
  return d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
};

function insightDestination(ins) {
  const hay = `${ins?.type || ''} ${ins?.title || ''} ${ins?.body || ''}`.toLowerCase();
  if (hay.includes('stock') || hay.includes('product')) return { to: '/app/products', label: 'Manage stock' };
  if (hay.includes('bundle') || hay.includes('combo')) return { to: '/app/bundles', label: 'Build bundle' };
  if (hay.includes('campaign') || hay.includes('market')) return { to: '/app/campaigns', label: 'Campaigns' };
  if (hay.includes('customer') || hay.includes('repeat')) return { to: '/app/customers', label: 'Customers' };
  return { to: '/app/orders', label: 'Orders' };
}

function ChartBox({ children }) {
  return (
    <div style={{ width: '100%', height: 264, position: 'relative' }}>
      <ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer>
    </div>
  );
}

function ChartSkeleton() {
  return <div className="skeleton" style={{ height: 264 }} />;
}

function CardHead({ title, subtitle, action }) {
  return (
    <div className="card__header">
      <div>
        <h2 className="card__title">{title}</h2>
        {subtitle && <p className="card__subtitle">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export default function Analytics() {
  const { activeBusiness } = useAuth();
  const bid = activeBusiness?.id;
  const [days, setDays] = useState(90);
  const [salesView, setSalesView] = useState('combo'); // 'combo' | 'area'
  const [sellerMetric, setSellerMetric] = useState('revenue'); // 'revenue' | 'qty'
  const [campSort, setCampSort] = useState({ key: 'revenue', dir: 'desc' });

  const dashApi = useApi(
    bid ? '/analytics/dashboard' : null,
    { business_id: bid, days },
    { enabled: Boolean(bid) }
  );
  const insightApi = useApi(
    bid ? '/analytics/insights' : null,
    { business_id: bid },
    { enabled: Boolean(bid) }
  );
  const campApi = useApi(
    bid ? '/analytics/campaign-performance' : null,
    { business_id: bid },
    { enabled: Boolean(bid) }
  );

  const dash = dashApi.data;
  const s = dash?.summary;
  const loading = dashApi.loading;
  const error = dashApi.error;
  const insights = insightApi.data || [];
  const campaigns = campApi.data || [];

  const monthly = useMemo(
    () =>
      (dash?.monthly_sales || []).map((r) => ({
        ...r,
        label: fmtMonth(r.month),
      })),
    [dash]
  );

  const growth = useMemo(
    () =>
      (dash?.customer_growth || []).map((r) => ({
        ...r,
        label: fmtMonth(r.month),
      })),
    [dash]
  );

  const bestSellers = useMemo(() => {
    const list = [...(dash?.best_sellers || [])];
    list.sort((a, b) =>
      sellerMetric === 'qty'
        ? Number(b.qty || 0) - Number(a.qty || 0)
        : Number(b.revenue || 0) - Number(a.revenue || 0)
    );
    return list;
  }, [dash, sellerMetric]);

  const statusData = useMemo(
    () =>
      Object.entries(dash?.order_statuses || {}).map(([name, value]) => ({
        name,
        value: Number(value) || 0,
      })),
    [dash]
  );
  const totalStatusOrders = useMemo(
    () => statusData.reduce((sum, item) => sum + item.value, 0),
    [statusData]
  );

  const sortedCampaigns = useMemo(() => {
    const list = [...campaigns];
    list.sort((a, b) => {
      const av = Number(a?.[campSort.key] || 0);
      const bv = Number(b?.[campSort.key] || 0);
      return campSort.dir === 'asc' ? av - bv : bv - av;
    });
    return list;
  }, [campaigns, campSort]);

  const toggleSort = (key) => {
    setCampSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' }
        : { key, dir: 'desc' }
    );
  };

  const sortArrow = (key) => {
    if (campSort.key !== key) return '';
    return campSort.dir === 'desc' ? ' ↓' : ' ↑';
  };

  const lowStock = dash?.low_stock || [];
  const outOfStock = dash?.out_of_stock || [];

  const refreshAll = () => {
    dashApi.refetch();
    insightApi.refetch();
    campApi.refetch();
  };

  if (!bid) {
    return (
      <EmptyState
        icon="◍"
        title="Set up your business first"
        message="Analytics are computed from your store's recorded orders, so we need a business profile first."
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
          <h1>Analytics</h1>
          <p>
            {activeBusiness.name} · last {days} days · source: {dash?.source || 'actual_sales_data'}
          </p>
        </div>
        <div className="page-head__actions">
          <Link to="/app/orders" className="btn btn--secondary">
            View orders
          </Link>
          <button type="button" className="btn btn--primary" onClick={refreshAll} disabled={loading}>
            ↻ Refresh data
          </button>
        </div>
      </div>

      <div className="tabs" role="tablist" aria-label="Date range">
        {RANGES.map((d) => (
          <button
            key={d}
            type="button"
            role="tab"
            aria-selected={days === d}
            className={`tab${days === d ? ' active' : ''}`}
            onClick={() => setDays(d)}
          >
            {d} days
          </button>
        ))}
      </div>

      {error && (
        <div className="alert alert--error mb-3" role="alert">
          <strong>Could not load analytics</strong>
          {error.message}
          <div className="mt-2">
            <button type="button" className="btn btn--sm btn--secondary" onClick={refreshAll}>
              Try again
            </button>
          </div>
        </div>
      )}

      <div className="grid grid--4 mb-3">
        <StatCard
          label={`Revenue (${days} days)`}
          value={loading ? '…' : inr(s?.total_revenue)}
          count={s?.total_revenue}
          format={inr}
          sub={`${num(s?.total_orders)} orders`}
          spark={monthly.map((m) => Number(m.revenue || 0))}
          to="/app/orders"
        />
        <StatCard
          label="Orders"
          value={loading ? '…' : num(s?.total_orders)}
          count={s?.total_orders}
          format={num}
          sub={`Period of ${dash?.period_days ?? days} days`}
          spark={monthly.map((m) => Number(m.orders || 0))}
          to="/app/orders"
        />
        <StatCard
          label="Average order value"
          value={loading ? '…' : inr(s?.average_order_value)}
          count={s?.average_order_value}
          format={inr}
          sub="Recorded order totals"
          spark={monthly.map((m) => (m.orders > 0 ? Math.round(m.revenue / m.orders) : 0))}
          to="/app/pricing"
        />
        <StatCard
          label="Repeat purchase rate"
          value={loading ? '…' : `${Number(s?.repeat_purchase_rate || 0)}%`}
          sub="Customers who ordered more than once"
          to="/app/customers"
        />
      </div>

      <div className="grid grid--2 mb-3">
        <StatCard
          label="Total customers"
          value={loading ? '…' : num(s?.total_customers)}
          count={s?.total_customers}
          format={num}
          sub="Customers with at least one order"
          spark={growth.map((g) => Number(g.customers || 0))}
          to="/app/customers"
        />
        <StatCard
          label="Estimated gross profit"
          value={loading ? '…' : inr(s?.estimated_gross_profit)}
          count={s?.estimated_gross_profit}
          format={inr}
          sub="Revenue minus recorded unit costs"
          to="/app/pricing"
        />
      </div>

      <div className="grid grid--2">
        <section className="card">
          <CardHead
            title="Monthly sales"
            subtitle={
              salesView === 'combo'
                ? 'Revenue (bars) and orders (line) from recorded orders'
                : 'Cumulative revenue curve across recorded orders'
            }
            action={
              <div className="segmented" role="group" aria-label="Sales chart mode">
                <button
                  type="button"
                  className={`segmented__btn${salesView === 'combo' ? ' is-active' : ''}`}
                  onClick={() => setSalesView('combo')}
                >
                  Bars + Line
                </button>
                <button
                  type="button"
                  className={`segmented__btn${salesView === 'area' ? ' is-active' : ''}`}
                  onClick={() => setSalesView('area')}
                >
                  Area
                </button>
              </div>
            }
          />
          {loading ? (
            <ChartSkeleton />
          ) : monthly.length === 0 ? (
            <p className="muted small mb-0">No sales recorded in this period yet.</p>
          ) : (
            <ChartBox>
              {salesView === 'combo' ? (
                <BarChart data={monthly} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e6e2d8" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis yAxisId="l" tick={{ fontSize: 11 }} tickFormatter={(v) => num(v)} />
                  <YAxis yAxisId="r" orientation="right" tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v, n) => (n === 'Revenue' ? inr(v) : num(v))} />
                  <Legend />
                  <Bar yAxisId="l" dataKey="revenue" name="Revenue" fill="#2a8551" radius={[4, 4, 0, 0]} />
                  <Line
                    yAxisId="r"
                    dataKey="orders"
                    name="Orders"
                    type="monotone"
                    stroke="#e0a458"
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: '#e0a458' }}
                  />
                </BarChart>
              ) : (
                <AreaChart data={monthly} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="salesAreaFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2a8551" stopOpacity={0.45} />
                      <stop offset="95%" stopColor="#2a8551" stopOpacity={0.04} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e6e2d8" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => num(v)} />
                  <Tooltip formatter={(v) => inr(v)} />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    name="Revenue"
                    stroke="#1f6f43"
                    strokeWidth={2.4}
                    fill="url(#salesAreaFill)"
                  />
                </AreaChart>
              )}
            </ChartBox>
          )}
        </section>

        <section className="card">
          <CardHead title="Order status mix" subtitle="Live breakdown by fulfilment stage" />
          {loading ? (
            <ChartSkeleton />
          ) : statusData.length === 0 ? (
            <p className="muted small mb-0">No orders recorded yet.</p>
          ) : (
            <div style={{ width: '100%', height: 264, position: 'relative' }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="48%"
                    innerRadius={54}
                    outerRadius={88}
                    paddingAngle={3}
                  >
                    {statusData.map((d, i) => (
                      <Cell key={d.name} fill={PALETTE[i % PALETTE.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v) => num(v)} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: '44%',
                  transform: 'translate(-50%, -50%)',
                  textAlign: 'center',
                  pointerEvents: 'none',
                }}
              >
                <div className="mono" style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--ink-900)', lineHeight: 1.1 }}>
                  {num(totalStatusOrders)}
                </div>
                <div className="tiny muted">Orders</div>
              </div>
            </div>
          )}
        </section>

        <section className="card">
          <CardHead title="Customer growth" subtitle="New customers recorded per month" />
          {loading ? (
            <ChartSkeleton />
          ) : growth.length === 0 ? (
            <p className="muted small mb-0">Customer growth appears once orders arrive.</p>
          ) : (
            <ChartBox>
              <AreaChart data={growth} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="growthFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#5cbf85" stopOpacity={0.55} />
                    <stop offset="95%" stopColor="#5cbf85" stopOpacity={0.05} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e6e2d8" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => num(v)} />
                <Area
                  type="monotone"
                  dataKey="customers"
                  name="Customers"
                  stroke="#1f6f43"
                  strokeWidth={2.5}
                  fill="url(#growthFill)"
                />
              </AreaChart>
            </ChartBox>
          )}
        </section>

        <section className="card">
          <CardHead
            title="Best sellers"
            subtitle={`Ranked by ${sellerMetric === 'qty' ? 'units sold' : 'recorded revenue'}`}
            action={
              <div className="segmented" role="group" aria-label="Best seller metric">
                <button
                  type="button"
                  className={`segmented__btn${sellerMetric === 'revenue' ? ' is-active' : ''}`}
                  onClick={() => setSellerMetric('revenue')}
                >
                  Revenue
                </button>
                <button
                  type="button"
                  className={`segmented__btn${sellerMetric === 'qty' ? ' is-active' : ''}`}
                  onClick={() => setSellerMetric('qty')}
                >
                  Units
                </button>
              </div>
            }
          />
          {loading ? (
            <ChartSkeleton />
          ) : bestSellers.length === 0 ? (
            <p className="muted small mb-0">No product sales recorded yet.</p>
          ) : (
            <ChartBox>
              <BarChart
                data={bestSellers}
                layout="vertical"
                margin={{ top: 8, right: 16, left: 8, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e6e2d8" />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11 }}
                  tickFormatter={(v) => (sellerMetric === 'revenue' ? num(v) : num(v))}
                />
                <YAxis type="category" dataKey="name" width={132} tick={{ fontSize: 11 }} />
                <Tooltip
                  formatter={(v) =>
                    sellerMetric === 'revenue' ? [inr(v), 'Revenue'] : [num(v), 'Units sold']
                  }
                />
                <Bar
                  dataKey={sellerMetric}
                  name={sellerMetric === 'revenue' ? 'Revenue' : 'Units'}
                  fill={sellerMetric === 'revenue' ? '#2a8551' : '#e0a458'}
                  radius={[0, 4, 4, 0]}
                />
              </BarChart>
            </ChartBox>
          )}
        </section>
      </div>

      <div className="grid grid--2 mt-3">
        <section className="card">
          <CardHead
            title="Stock watchlist"
            subtitle="Computed from current stock levels"
            action={
              <Link to="/app/products" className="btn btn--ghost btn--sm">
                Manage stock →
              </Link>
            }
          />
          {loading && <div className="skeleton" style={{ height: 90 }} />}
          {!loading && lowStock.length === 0 && outOfStock.length === 0 && (
            <p className="muted small mb-0">Every product is above its reorder threshold.</p>
          )}
          {!loading && (
            <div className="flex gap-1 wrap mb-0">
              {outOfStock.map((p) => (
                <Link
                  key={`o-${p.name}`}
                  to="/app/products"
                  className="dash-stock-btn dash-stock-btn--out"
                >
                  <span className="dot" aria-hidden="true" />
                  <span>Out: {p.name} (0)</span>
                </Link>
              ))}
              {lowStock.map((p) => (
                <Link
                  key={`l-${p.name}`}
                  to="/app/products"
                  className="dash-stock-btn dash-stock-btn--low"
                >
                  <span className="dot" aria-hidden="true" />
                  <span>
                    Low: {p.name} (<span className="mono">{p.stock}</span> / min {p.threshold})
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="card">
          <CardHead title="Store insights" subtitle="Generated from your real data only" />
          {insightApi.loading && <div className="skeleton" style={{ height: 90 }} />}
          {!insightApi.loading && insightApi.error && (
            <div className="alert alert--error" role="alert">
              {insightApi.error.message}
            </div>
          )}
          {!insightApi.loading && !insightApi.error && insights.length === 0 && (
            <p className="muted small mb-0">Insights appear once there is enough order data.</p>
          )}
          <div className="grid" style={{ gap: '0.7rem' }}>
            {insights.map((ins, i) => {
              const cta = insightDestination(ins);
              const dotColor =
                ins.priority === 'high'
                  ? 'var(--warning)'
                  : ins.priority === 'medium'
                    ? 'var(--info)'
                    : 'var(--green-600)';
              return (
                <div key={`${ins.type}-${i}`} className="dash-action-item">
                  <div>
                    <div className="flex-center gap-1" style={{ gap: '0.45rem', marginBottom: 3 }}>
                      <span className="dot" style={{ color: dotColor }} aria-hidden="true" />
                      <strong className="small">{ins.title}</strong>
                    </div>
                    <p className="tiny muted mb-0">{ins.body}</p>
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

      <section className="card mt-3">
        <CardHead
          title="Campaign performance"
          subtitle="Click column headers to sort by budget, impressions, CTR, revenue or ROAS"
          action={
            <Link to="/app/campaigns" className="btn btn--ghost btn--sm">
              Campaign planner →
            </Link>
          }
        />
        {campApi.loading && <div className="skeleton" style={{ height: 120 }} />}
        {!campApi.loading && campApi.error && (
          <div className="alert alert--error" role="alert">
            {campApi.error.message}
          </div>
        )}
        {!campApi.loading && !campApi.error && campaigns.length === 0 && (
          <p className="muted small mb-0">
            No campaigns yet. Create one in the campaign planner to see CTR and ROAS here.
          </p>
        )}
        {!campApi.loading && !campApi.error && campaigns.length > 0 && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Campaign</th>
                  <th>Status</th>
                  <th>Channel</th>
                  <th className="th-num">
                    <button
                      type="button"
                      onClick={() => toggleSort('budget')}
                      style={{ background: 'none', border: 'none', font: 'inherit', color: 'inherit', cursor: 'pointer', textTransform: 'inherit', letterSpacing: 'inherit' }}
                    >
                      Budget{sortArrow('budget')}
                    </button>
                  </th>
                  <th className="th-num">
                    <button
                      type="button"
                      onClick={() => toggleSort('impressions')}
                      style={{ background: 'none', border: 'none', font: 'inherit', color: 'inherit', cursor: 'pointer', textTransform: 'inherit', letterSpacing: 'inherit' }}
                    >
                      Impressions{sortArrow('impressions')}
                    </button>
                  </th>
                  <th className="th-num">Reach</th>
                  <th className="th-num">Clicks</th>
                  <th className="th-num">
                    <button
                      type="button"
                      onClick={() => toggleSort('ctr_percent')}
                      style={{ background: 'none', border: 'none', font: 'inherit', color: 'inherit', cursor: 'pointer', textTransform: 'inherit', letterSpacing: 'inherit' }}
                    >
                      CTR{sortArrow('ctr_percent')}
                    </button>
                  </th>
                  <th className="th-num">Conversions</th>
                  <th className="th-num">
                    <button
                      type="button"
                      onClick={() => toggleSort('revenue')}
                      style={{ background: 'none', border: 'none', font: 'inherit', color: 'inherit', cursor: 'pointer', textTransform: 'inherit', letterSpacing: 'inherit' }}
                    >
                      Revenue{sortArrow('revenue')}
                    </button>
                  </th>
                  <th className="th-num">Spend</th>
                  <th className="th-num">
                    <button
                      type="button"
                      onClick={() => toggleSort('roas')}
                      style={{ background: 'none', border: 'none', font: 'inherit', color: 'inherit', cursor: 'pointer', textTransform: 'inherit', letterSpacing: 'inherit' }}
                    >
                      ROAS{sortArrow('roas')}
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody>
                {sortedCampaigns.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <strong>{c.name}</strong>
                    </td>
                    <td>
                      <StatusBadge status={c.status} />
                    </td>
                    <td>{c.channel || '—'}</td>
                    <td className="td-num mono">{inr(c.budget)}</td>
                    <td className="td-num mono">{num(c.impressions)}</td>
                    <td className="td-num mono">{num(c.reach)}</td>
                    <td className="td-num mono">{num(c.clicks)}</td>
                    <td className="td-num mono">{Number(c.ctr_percent || 0).toFixed(2)}%</td>
                    <td className="td-num mono">{num(c.conversions)}</td>
                    <td className="td-num mono">{inr(c.revenue)}</td>
                    <td className="td-num mono">{inr(c.spend)}</td>
                    <td className="td-num mono">
                      {Number(c.roas || 0).toFixed(2)}x
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="muted small mt-3 mb-0">
        All figures come only from orders recorded in MarketMate AI — nothing here is estimated,
        projected or invented. Last generated:{' '}
        {dash?.generated_at ? new Date(dash.generated_at).toLocaleString('en-IN') : '—'}.
      </p>
    </>
  );
}
