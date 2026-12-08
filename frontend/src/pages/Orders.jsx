import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import useApi from '../hooks/useApi';
import api from '../services/api';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import EmptyState from '../components/EmptyState';
import { StatusBadge } from './Dashboard';
import { safeExternalUrl } from '../utils/safeUrl';

const inr = (n) =>
  '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });

const STATUSES = ['Pending', 'Confirmed', 'Preparing', 'Shipped', 'Delivered', 'Cancelled'];
const DELIVERY_FEE = 40;
const FREE_DELIVERY_AT = 500;

const EMPTY_ORDER = {
  customer_name: '',
  customer_email: '',
  delivery_phone: '',
  delivery_address: '',
  delivery_city: '',
  payment_method: 'COD',
  notes: '',
  referral_code: '',
  redeem_points: '',
};

const when = (iso) =>
  iso
    ? new Date(iso).toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';

function detailLines(err) {
  if (!Array.isArray(err?.details)) return [];
  return err.details.map(
    (d) => `${d.field && d.field !== 'items' ? d.field + ': ' : ''}${d.message || ''}`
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

export default function Orders() {
  const { activeBusiness } = useAuth();
  const bid = activeBusiness?.id;
  const toast = useToast();

  const [tab, setTab] = useState('All');
  const [q, setQ] = useState('');
  const [dq, setDq] = useState('');

  useEffect(() => {
    const t = setTimeout(() => setDq(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  const { data: orders, loading, error, refetch } = useApi(
    bid ? '/orders' : null,
    { business_id: bid, q: dq || undefined, per_page: 100 },
    { enabled: Boolean(bid) }
  );

  const { data: products, refetch: refetchProducts } = useApi(
    bid ? '/products' : null,
    { business_id: bid, per_page: 100 },
    { enabled: Boolean(bid) }
  );

  const { data: rules } = useApi(
    bid ? '/loyalty/rules' : null,
    { business_id: bid },
    { enabled: Boolean(bid) }
  );

  const [detailId, setDetailId] = useState(null);
  const {
    data: detail,
    loading: detailLoading,
    error: detailError,
    refetch: refetchDetail,
  } = useApi(detailId ? `/orders/${detailId}` : null, null, { enabled: Boolean(detailId) });

  const [statusBusy, setStatusBusy] = useState(false);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const [payInfo, setPayInfo] = useState(null);
  const [payBusy, setPayBusy] = useState(false);

  const [newOpen, setNewOpen] = useState(false);
  const [orderForm, setOrderForm] = useState(EMPTY_ORDER);
  const [cart, setCart] = useState([]);
  const [pickId, setPickId] = useState('');
  const [pickQty, setPickQty] = useState(1);
  const [orderErrors, setOrderErrors] = useState({});
  const [orderError, setOrderError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const list = orders || [];
  const counts = { All: list.length };
  STATUSES.forEach((s) => {
    counts[s] = list.filter((o) => o.status === s).length;
  });
  const rows = tab === 'All' ? list : list.filter((o) => o.status === tab);

  const prodList = products || [];
  const prodMap = Object.fromEntries(prodList.map((p) => [p.id, p]));

  const r = rules || {};
  const rupeePerPoint = Number(r.rupee_per_point ?? 1);
  const maxRedeemPct = Number(r.max_redeem_percent ?? 20);
  const minRedeemPts = Number(r.min_redeem_points ?? 100);
  const pointsPerRupee = Number(r.points_per_rupee ?? 0.1);

  const subtotal = cart.reduce(
    (s, line) => s + (Number(prodMap[line.product_id]?.price) || 0) * line.quantity,
    0
  );
  const redeemPts = Math.max(0, Math.round(Number(orderForm.redeem_points) || 0));
  let discount =
    redeemPts >= minRedeemPts
      ? Math.min(redeemPts * rupeePerPoint, (subtotal * maxRedeemPct) / 100)
      : 0;
  discount = Math.round(discount * 100) / 100;
  const delivery = subtotal > 0 && subtotal < FREE_DELIVERY_AT ? DELIVERY_FEE : 0;
  const total = Math.round((subtotal - discount + delivery) * 100) / 100;
  const pointsToEarn = Math.floor(total * pointsPerRupee);

  const setF = (k, v) => setOrderForm((f) => ({ ...f, [k]: v }));

  function openNew() {
    setOrderForm(EMPTY_ORDER);
    setCart([]);
    setPickId('');
    setPickQty(1);
    setOrderErrors({});
    setOrderError(null);
    setNewOpen(true);
  }

  function openDetail(order) {
    setPayInfo(null);
    setDetailId(order.id);
  }

  function addToCart() {
    const p = prodMap[pickId];
    if (!p) {
      toast.error('Choose a product to add');
      return;
    }
    const qty = Math.max(1, Math.round(Number(pickQty) || 1));
    const stock = Number(p.stock) || 0;
    if (stock <= 0) {
      toast.error(`${p.name} is out of stock`);
      return;
    }
    const existing = cart.find((l) => l.product_id === pickId);
    const currentQty = existing ? existing.quantity : 0;
    if (currentQty + qty > stock) {
      toast.error(`Only ${stock} left of ${p.name}`);
      return;
    }
    setCart((c) =>
      existing
        ? c.map((l) => (l.product_id === pickId ? { ...l, quantity: l.quantity + qty } : l))
        : [...c, { product_id: pickId, quantity: qty }]
    );
    setPickId('');
    setPickQty(1);
  }

  function changeQty(productId, delta) {
    const stock = Number(prodMap[productId]?.stock) || 0;
    setCart((c) =>
      c.map((l) => {
        if (l.product_id !== productId) return l;
        const next = l.quantity + delta;
        if (next < 1) return l;
        if (stock > 0 && next > stock) return l;
        return { ...l, quantity: next };
      })
    );
  }

  function removeFromCart(productId) {
    setCart((c) => c.filter((l) => l.product_id !== productId));
  }

  async function createOrder(ev) {
    ev.preventDefault();
    const errs = {};
    if (orderForm.customer_name.trim().length < 1) errs.customer_name = 'Customer name is required.';
    if (
      orderForm.customer_email &&
      !/^\S+@\S+\.\S+$/.test(orderForm.customer_email.trim())
    ) {
      errs.customer_email = 'Enter a valid email address.';
    }
    if (cart.length === 0) errs.cart = 'Add at least one product to the order.';
    setOrderErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setOrderError(null);
    setSubmitting(true);
    try {
      await api.post('/orders', {
        business_id: bid,
        customer_name: orderForm.customer_name.trim(),
        customer_email: orderForm.customer_email.trim() || null,
        delivery_phone: orderForm.delivery_phone.trim() || null,
        delivery_address: orderForm.delivery_address.trim() || null,
        delivery_city: orderForm.delivery_city.trim() || null,
        payment_method: orderForm.payment_method,
        notes: orderForm.notes.trim() || null,
        referral_code: orderForm.referral_code.trim().toUpperCase() || null,
        redeem_points: redeemPts,
        items: cart.map((l) => ({ product_id: l.product_id, quantity: l.quantity })),
      });
      toast.success('Order created');
      setNewOpen(false);
      setOrderForm(EMPTY_ORDER);
      setCart([]);
      refetch();
      refetchProducts();
    } catch (err) {
      setOrderError(err);
    } finally {
      setSubmitting(false);
    }
  }

  async function changeStatus(order, status, reason) {
    if (statusBusy) return;
    setStatusBusy(true);
    try {
      await api.post(`/orders/${order.id}/status`, {
        status,
        ...(reason ? { reason } : {}),
      });
      toast.success(`${order.order_number} marked ${status}`);
      setCancelTarget(null);
      setCancelReason('');
      refetch();
      if (detailId === order.id) refetchDetail();
    } catch (err) {
      toast.fromError(err, 'Could not update the status');
    } finally {
      setStatusBusy(false);
    }
  }

  async function confirmDelete() {
    await api.del(`/orders/${deleteTarget.id}`);
    toast.success('Order deleted');
    setDeleteTarget(null);
    setDetailId(null);
    refetch();
  }

  async function paymentLink(order) {
    setPayBusy(true);
    setPayInfo(null);
    try {
      const res = await api.post(`/orders/${order.id}/payment/link`);
      const safeUrl = safeExternalUrl(res?.payment_url);
      if (!res?.configured) {
        setPayInfo({ type: 'info', text: res.message });
      } else if (safeUrl) {
        setPayInfo({
          type: 'success',
          text: 'Payment link created. Opening it in a new tab.',
        });
        window.open(safeUrl, '_blank', 'noopener,noreferrer');
      } else {
        setPayInfo({ type: 'error', text: res.message || 'Could not create a payment link.' });
      }
    } catch (err) {
      setPayInfo({ type: 'error', text: err.message || 'Could not create a payment link.' });
    } finally {
      setPayBusy(false);
    }
  }

  if (!bid) {
    return (
      <EmptyState
        icon="☰"
        title="Set up your business first"
        message="Orders are recorded against a business profile so stock, totals and loyalty points stay correct."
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
          <h1>Orders</h1>
          <p>
            {activeBusiness.name} · every total below is computed from your live product prices
          </p>
        </div>
        <div className="page-head__actions">
          <button type="button" className="btn btn--primary" onClick={openNew}>
            + New order
          </button>
        </div>
      </div>

      <div className="tabs" role="tablist">
        {['All', ...STATUSES].map((s) => (
          <button
            key={s}
            type="button"
            className={`tab${tab === s ? ' active' : ''}`}
            onClick={() => setTab(s)}
          >
            {s} ({counts[s] ?? 0})
          </button>
        ))}
      </div>

      <div className="flex gap-1 wrap mb-2" style={{ alignItems: 'center' }}>
        <input
          className="input"
          placeholder="Search order number, customer, email or phone…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          style={{ flex: '1 1 300px', maxWidth: 460 }}
          aria-label="Search orders"
        />
        <button type="button" className="btn btn--secondary" onClick={openNew}>
          + New order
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

      {!loading && rows.length === 0 && (
        <EmptyState
          icon="☰"
          title={tab === 'All' && !dq ? 'No orders yet' : `No ${tab.toLowerCase()} orders`}
          message={
            tab === 'All' && !dq
              ? 'Create the first order manually, or share your storefront link with buyers.'
              : 'Orders move into this tab as their status changes.'
          }
          action={
            <button type="button" className="btn btn--primary" onClick={openNew}>
              Create order
            </button>
          }
        />
      )}

      {!loading && rows.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Order</th>
                <th>Customer</th>
                <th>Date</th>
                <th className="th-num">Items</th>
                <th className="th-num">Total</th>
                <th>Payment</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => (
                <tr key={o.id}>
                  <td>
                    <strong className="mono">{o.order_number}</strong>
                    {o.notes && <div className="tiny muted">Note: {o.notes}</div>}
                  </td>
                  <td>
                    {o.customer_name}
                    <div className="tiny muted">{o.customer_email || o.delivery_phone || '—'}</div>
                  </td>
                  <td className="tiny muted">{when(o.placed_at)}</td>
                  <td className="td-num mono">{(o.items || []).length}</td>
                  <td className="td-num mono">
                    <strong>{inr(o.total)}</strong>
                    {Number(o.discount) > 0 && (
                      <div className="tiny muted">−{inr(o.discount)} discount</div>
                    )}
                  </td>
                  <td>
                    <StatusBadge status={o.payment_status || 'Pending'} />
                    <div className="tiny muted">{o.payment_method}</div>
                  </td>
                  <td>
                    <StatusBadge status={o.status} />
                  </td>
                  <td>
                    <div className="flex gap-1" style={{ alignItems: 'center' }}>
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        onClick={() => openDetail(o)}
                      >
                        View
                      </button>
                      <select
                        className="select"
                        style={{ width: 'auto', minWidth: 135 }}
                        value={o.status}
                        aria-label={`Change status for ${o.order_number}`}
                        onChange={(e) => {
                          const v = e.target.value;
                          if (v === o.status) return;
                          if (v === 'Cancelled') {
                            setCancelReason('');
                            setCancelTarget(o);
                          } else {
                            changeStatus(o, v);
                          }
                        }}
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                      {(o.status === 'Pending' || o.status === 'Cancelled') && (
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          onClick={() => setDeleteTarget(o)}
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="tiny muted mt-2 mb-0">
        Showing the latest {list.length} orders{list.length >= 100 ? ' (first 100)' : ''} ·
        status counts are computed from these records.
      </p>

      {/* ---------------------------------------------------------- New order */}
      <Modal
        open={newOpen}
        title="New order"
        onClose={() => setNewOpen(false)}
        wide
        footer={
          <>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setNewOpen(false)}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="new-order-form"
              className="btn btn--primary"
              disabled={submitting}
            >
              {submitting && <span className="btn__spinner" aria-hidden="true" />}
              Create order · {inr(total)}
            </button>
          </>
        }
      >
        <form id="new-order-form" onSubmit={createOrder}>
          {orderError && (
            <div className="alert alert--error mb-2" role="alert">
              <div>
                <strong>{orderError.message}</strong>
                {detailLines(orderError).map((line, i) => (
                  <div key={i}>{line}</div>
                ))}
              </div>
            </div>
          )}

          <div className="form-row">
            <Field label="Customer name *" error={orderErrors.customer_name}>
              <input
                className={`input${orderErrors.customer_name ? ' input--error' : ''}`}
                value={orderForm.customer_name}
                onChange={(e) => setF('customer_name', e.target.value)}
                placeholder="Full name"
                maxLength={150}
              />
            </Field>
            <Field label="Email" error={orderErrors.customer_email}>
              <input
                type="email"
                className={`input${orderErrors.customer_email ? ' input--error' : ''}`}
                value={orderForm.customer_email}
                onChange={(e) => setF('customer_email', e.target.value)}
                placeholder="buyer@example.com"
                maxLength={200}
              />
            </Field>
            <Field label="Phone">
              <input
                className="input"
                value={orderForm.delivery_phone}
                onChange={(e) => setF('delivery_phone', e.target.value)}
                placeholder="+91…"
                maxLength={40}
              />
            </Field>
          </div>

          <div className="form-row">
            <Field label="Delivery address">
              <input
                className="input"
                value={orderForm.delivery_address}
                onChange={(e) => setF('delivery_address', e.target.value)}
                placeholder="Flat, street, area"
                maxLength={600}
              />
            </Field>
            <Field label="City">
              <input
                className="input"
                value={orderForm.delivery_city}
                onChange={(e) => setF('delivery_city', e.target.value)}
                maxLength={120}
              />
            </Field>
            <Field label="Payment method">
              <select
                className="select"
                value={orderForm.payment_method}
                onChange={(e) => setF('payment_method', e.target.value)}
              >
                <option value="COD">Cash on delivery</option>
                <option value="UPI">UPI</option>
              </select>
            </Field>
          </div>

          <div className="divider" />

          <h4 className="mb-1">Products</h4>
          {orderErrors.cart && <div className="field__error mb-1">{orderErrors.cart}</div>}

          {prodList.length === 0 && (
            <div className="alert alert--warning mb-2" role="alert">
              <div>
                No products yet — add products first so this order can reserve real stock.
              </div>
            </div>
          )}

          <div className="form-row">
            <Field label="Product">
              <select
                className="select"
                value={pickId}
                onChange={(e) => setPickId(e.target.value)}
                disabled={prodList.length === 0}
              >
                <option value="">Choose a product…</option>
                {prodList.map((p) => (
                  <option key={p.id} value={p.id} disabled={Number(p.stock) <= 0}>
                    {p.name} — {inr(p.price)}
                    {Number(p.stock) <= 0 ? ' (out of stock)' : ` (${p.stock} left)`}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Quantity">
              <input
                type="number"
                min="1"
                step="1"
                className="input"
                value={pickQty}
                onChange={(e) => setPickQty(e.target.value)}
              />
            </Field>
          </div>
          <button type="button" className="btn btn--secondary mb-2" onClick={addToCart}>
            + Add to order
          </button>

          {cart.length === 0 ? (
            <p className="muted small">No products added yet.</p>
          ) : (
            <div className="mb-2">
              {cart.map((line) => {
                const p = prodMap[line.product_id];
                const price = Number(p?.price) || 0;
                return (
                  <div
                    key={line.product_id}
                    className="flex-between mb-1"
                    style={{ paddingBottom: 8, borderBottom: '1px solid var(--cream-200)' }}
                  >
                    <div>
                      <strong className="small">{p?.name || 'Product'}</strong>
                      <div className="tiny muted mono">{inr(price)} each</div>
                    </div>
                    <div className="flex-center gap-1">
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        onClick={() => changeQty(line.product_id, -1)}
                        aria-label="Decrease quantity"
                      >
                        −
                      </button>
                      <span className="mono small" style={{ minWidth: 22, textAlign: 'center' }}>
                        {line.quantity}
                      </span>
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        onClick={() => changeQty(line.product_id, 1)}
                        aria-label="Increase quantity"
                      >
                        +
                      </button>
                      <span
                        className="mono small"
                        style={{ minWidth: 74, textAlign: 'right', fontWeight: 600 }}
                      >
                        {inr(price * line.quantity)}
                      </span>
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        onClick={() => removeFromCart(line.product_id)}
                        aria-label="Remove from order"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="form-row">
            <Field
              label="Redeem loyalty points"
              hint={`Min ${minRedeemPts} points · worth ₹1 each, capped at ${maxRedeemPct}% of subtotal`}
            >
              <input
                type="number"
                min="0"
                step="1"
                className="input"
                value={orderForm.redeem_points}
                onChange={(e) => setF('redeem_points', e.target.value)}
                placeholder="0"
              />
            </Field>
            <Field label="Referral code" hint="Completes a pending referral for this customer">
              <input
                className="input"
                value={orderForm.referral_code}
                onChange={(e) => setF('referral_code', e.target.value)}
                placeholder="e.g. FRIEND10"
                maxLength={40}
              />
            </Field>
            <Field label="Order notes">
              <input
                className="input"
                value={orderForm.notes}
                onChange={(e) => setF('notes', e.target.value)}
                placeholder="Delivery instructions…"
                maxLength={1000}
              />
            </Field>
          </div>

          <div className="alert alert--info mb-0" role="status">
            <div style={{ width: '100%' }}>
              <div className="flex-between small">
                <span className="muted">Subtotal</span>
                <span className="mono">{inr(subtotal)}</span>
              </div>
              <div className="flex-between small">
                <span className="muted">
                  Delivery{subtotal > 0 && subtotal < FREE_DELIVERY_AT
                    ? ` (₹${DELIVERY_FEE} under ₹${FREE_DELIVERY_AT})`
                    : ''}
                </span>
                <span className="mono">{inr(delivery)}</span>
              </div>
              <div className="flex-between small">
                <span className="muted">
                  Loyalty discount{discount > 0 ? ` (${redeemPts} points)` : ''}
                </span>
                <span className="mono">−{inr(discount)}</span>
              </div>
              <div className="flex-between" style={{ fontWeight: 700, fontSize: '1rem' }}>
                <span>Total</span>
                <span className="mono">{inr(total)}</span>
              </div>
              <div className="tiny muted mt-1">
                Customer earns about {pointsToEarn} points. Delivery is ₹{DELIVERY_FEE} below ₹
                {FREE_DELIVERY_AT} and free at ₹{FREE_DELIVERY_AT}+.
              </div>
            </div>
          </div>
        </form>
      </Modal>

      {/* ------------------------------------------------------- Order detail */}
      <Modal
        open={Boolean(detailId)}
        title={detail ? `Order ${detail.order_number}` : 'Order'}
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
        {detail && detail.id !== detailId && detailLoading && (
          <div className="skeleton" style={{ height: 240 }} />
        )}
        {detail && detail.id === detailId && (
          <>
            <div className="flex gap-1 wrap mb-2">
              <StatusBadge status={detail.status} />
              <span className="badge badge--grey">
                {detail.payment_method} · {detail.payment_status}
              </span>
              <span className="badge badge--grey">{when(detail.placed_at)}</span>
              {Number(detail.points_earned) > 0 && (
                <span className="badge badge--blue">+{detail.points_earned} pts</span>
              )}
              {Number(detail.points_redeemed) > 0 && (
                <span className="badge badge--amber">−{detail.points_redeemed} pts redeemed</span>
              )}
            </div>

            <div className="grid grid--2 mb-2">
              <div>
                <div className="field__label">Customer</div>
                <p className="small mb-0">
                  {detail.customer_name}
                  {detail.customer_email && (
                    <>
                      <br />
                      {detail.customer_email}
                    </>
                  )}
                  {detail.delivery_phone && (
                    <>
                      <br />
                      {detail.delivery_phone}
                    </>
                  )}
                </p>
                <p className="small muted mb-0 mt-1">
                  {detail.delivery_address || 'No address recorded'}
                  {detail.delivery_city ? `, ${detail.delivery_city}` : ''}
                </p>
                {detail.notes && <p className="tiny muted mt-1">Note: {detail.notes}</p>}
                {detail.status === 'Cancelled' && detail.cancelled_reason && (
                  <div className="alert alert--warning mt-1">
                    <div>Cancelled: {detail.cancelled_reason}</div>
                  </div>
                )}
              </div>
              <div>
                <div className="field__label">Totals</div>
                <div className="flex-between small mb-0">
                  <span className="muted">Subtotal</span>
                  <span className="mono">{inr(detail.subtotal)}</span>
                </div>
                <div className="flex-between small mb-0">
                  <span className="muted">Discount</span>
                  <span className="mono">−{inr(detail.discount)}</span>
                </div>
                <div className="flex-between small mb-0">
                  <span className="muted">Delivery fee</span>
                  <span className="mono">{inr(detail.delivery_fee)}</span>
                </div>
                <hr className="divider" style={{ margin: '0.6rem 0' }} />
                <div className="flex-between" style={{ fontWeight: 700 }}>
                  <span>Total</span>
                  <span className="mono">{inr(detail.total)}</span>
                </div>
              </div>
            </div>

            <div className="table-wrap mb-2">
              <table>
                <thead>
                  <tr>
                    <th>Item</th>
                    <th className="th-num">Qty</th>
                    <th className="th-num">Unit</th>
                    <th className="th-num">Line total</th>
                  </tr>
                </thead>
                <tbody>
                  {(detail.items || []).map((it) => (
                    <tr key={it.id || it.product_id}>
                      <td>{it.product_name}</td>
                      <td className="td-num mono">{it.quantity}</td>
                      <td className="td-num mono">{inr(it.unit_price)}</td>
                      <td className="td-num mono">
                        <strong>{inr(it.line_total)}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="field__label">Move this order forward</div>
            <div className="flex gap-1 wrap mb-2">
              {STATUSES.filter((s) => s !== detail.status && s !== 'Cancelled').map((s) => (
                <button
                  key={s}
                  type="button"
                  className="btn btn--secondary btn--sm"
                  disabled={statusBusy}
                  onClick={() => changeStatus(detail, s)}
                >
                  Mark {s}
                </button>
              ))}
              {detail.status !== 'Cancelled' && (
                <button
                  type="button"
                  className="btn btn--danger btn--sm"
                  disabled={statusBusy}
                  onClick={() => {
                    setCancelReason('');
                    setCancelTarget(detail);
                  }}
                >
                  Cancel order
                </button>
              )}
            </div>

            <div className="field__label">Payment</div>
            <div className="flex gap-1 wrap mb-2">
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                disabled={payBusy}
                onClick={() => paymentLink(detail)}
              >
                {payBusy && <span className="btn__spinner" aria-hidden="true" />}
                Create payment link
              </button>
              {safeExternalUrl(detail.payment_reference) && (
                <a
                  className="btn btn--ghost btn--sm"
                  href={safeExternalUrl(detail.payment_reference)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open payment page
                </a>
              )}
            </div>
            {payInfo && (
              <div className={`alert alert--${payInfo.type} mb-2`} role="alert">
                <div>{payInfo.text}</div>
              </div>
            )}

            {(detail.status === 'Pending' || detail.status === 'Cancelled') && (
              <button
                type="button"
                className="btn btn--danger btn--sm"
                onClick={() => setDeleteTarget(detail)}
              >
                Delete order
              </button>
            )}
          </>
        )}
      </Modal>

      {/* ------------------------------------------------------ Cancel reason */}
      <Modal
        open={Boolean(cancelTarget)}
        title={`Cancel ${cancelTarget?.order_number || 'order'}`}
        onClose={() => setCancelTarget(null)}
        footer={
          <>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setCancelTarget(null)}
              disabled={statusBusy}
            >
              Keep order
            </button>
            <button
              type="button"
              className="btn btn--danger"
              disabled={statusBusy}
              onClick={() =>
                changeStatus(cancelTarget, 'Cancelled', cancelReason.trim() || undefined)
              }
            >
              {statusBusy && <span className="btn__spinner" aria-hidden="true" />}
              Cancel order
            </button>
          </>
        }
      >
        <div className="field mb-0">
          <span className="field__label">Reason (optional)</span>
          <input
            className="input"
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="e.g. Customer changed their mind"
            maxLength={500}
          />
          <div className="field__hint">
            Stock for this order is returned to inventory automatically.
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete this order?"
        message={`${deleteTarget?.order_number} will be permanently removed. Only pending or cancelled orders can be deleted.`}
        confirmLabel="Delete order"
        danger
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}
