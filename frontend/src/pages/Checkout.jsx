import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import EmptyState from '../components/EmptyState';
import { loadCart, saveCart } from './Storefront';
import { UpiLogo, RazorpayLogo } from '../components/AppLogos';
import './checkout.css';

const inr = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });

export default function Checkout() {
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();

  const businessId = location.state?.businessId || null;
  const [cart, setCart] = useState(loadCart);
  const [store, setStore] = useState(null);
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const [placedOrder, setPlacedOrder] = useState(null);

  const [form, setForm] = useState({
    customer_name: '',
    customer_email: '',
    delivery_phone: '',
    delivery_address: '',
    delivery_city: '',
    payment_method: 'COD',
    notes: '',
    referral_code: '',
    redeem_points: 0,
  });

  useEffect(() => {
    if (!businessId && cart.length) {
      // recover business id from the first product if opened directly
      api
        .get('/storefront/products', { per_page: 60 })
        .then((rows) => {
          const hit = (Array.isArray(rows) ? rows : []).find((p) =>
            cart.some((c) => c.id === p.id)
          );
          if (hit) {
            localStorage.setItem('marketmate.checkoutBusiness', hit.business_id);
          }
        })
        .catch(() => {});
    }
  }, [businessId, cart]);

  const bid = businessId || localStorage.getItem('marketmate.checkoutBusiness');

  useEffect(() => {
    if (!bid) return;
    api.get(`/storefront/business/${bid}`).then(setStore).catch(() => setStore(null));
  }, [bid]);

  const subtotal = useMemo(() => cart.reduce((n, i) => n + i.price * i.quantity, 0), [cart]);
  const deliveryFee = subtotal > 0 && subtotal < 500 ? 40 : 0;
  const discount = Math.min(Number(form.redeem_points) || 0, subtotal * 0.2);
  const total = Math.max(0, subtotal - discount + deliveryFee);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const setQty = (id, qty) => {
    setCart((prev) => {
      const next = prev
        .map((i) => (i.id === id ? { ...i, quantity: Math.max(0, qty) } : i))
        .filter((i) => i.quantity > 0);
      saveCart(next);
      return next;
    });
  };

  const validate = () => {
    const e = {};
    if (!form.customer_name.trim()) e.customer_name = 'Name is required';
    if (!form.delivery_phone.trim()) e.delivery_phone = 'Phone is required';
    else if (!/^[+\d][\d\s-]{7,}$/.test(form.delivery_phone.trim()))
      e.delivery_phone = 'Enter a valid phone number';
    if (!form.delivery_address.trim()) e.delivery_address = 'Delivery address is required';
    if (!form.delivery_city.trim()) e.delivery_city = 'City is required';
    if (form.customer_email && !/^\S+@\S+\.\S+$/.test(form.customer_email.trim()))
      e.customer_email = 'Enter a valid email';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const placeOrder = async () => {
    if (!validate()) {
      setStep(1);
      return;
    }
    if (!bid) {
      toast.error('Could not identify the store for this cart.');
      return;
    }
    if (!cart.length) {
      toast.error('Your cart is empty.');
      return;
    }
    setBusy(true);
    try {
      const order = await api.post('/orders', {
        business_id: bid,
        customer_name: form.customer_name.trim(),
        customer_email: form.customer_email.trim() || null,
        delivery_phone: form.delivery_phone.trim(),
        delivery_address: form.delivery_address.trim(),
        delivery_city: form.delivery_city.trim(),
        payment_method: form.payment_method,
        notes: form.notes.trim() || null,
        referral_code: form.referral_code.trim() || null,
        redeem_points: Number(form.redeem_points) || 0,
        items: cart.map((i) => ({ product_id: i.id, quantity: i.quantity })),
      });
      setPlacedOrder(order);
      saveCart([]);
      setCart([]);
      setStep(3);
      toast.success('Order placed successfully!');
    } catch (err) {
      const details = err.details;
      if (Array.isArray(details) && details.length) {
        toast.error(details.map((d) => d.message).join('; '));
      } else {
        toast.error(toast.fromError(err, 'Could not place the order'));
      }
    } finally {
      setBusy(false);
    }
  };

  if (step === 3 && placedOrder) {
    return (
      <div className="checkout-screen">
        <div className="checkout-card checkout-card--success">
          <div className="checkout-success__icon">✓</div>
          <h1>Order confirmed</h1>
          <p className="muted">
            Order number <strong className="mono">{placedOrder.order_number}</strong>
          </p>
          <div className="checkout-success__totals">
            <div className="flex-between"><span className="muted">Subtotal</span><span className="mono">{inr(placedOrder.subtotal)}</span></div>
            {placedOrder.discount > 0 && (
              <div className="flex-between"><span className="muted">Discount</span><span className="mono">−{inr(placedOrder.discount)}</span></div>
            )}
            <div className="flex-between"><span className="muted">Delivery</span><span className="mono">{placedOrder.delivery_fee > 0 ? inr(placedOrder.delivery_fee) : 'Free'}</span></div>
            <hr className="divider" />
            <div className="flex-between"><strong>Total</strong><strong className="mono">{inr(placedOrder.total)}</strong></div>
            {placedOrder.points_earned > 0 && (
              <div className="flex-between small" style={{ color: 'var(--green-700)' }}>
                <span>Loyalty points earned</span><span>+{placedOrder.points_earned}</span>
              </div>
            )}
          </div>
          <div className="flex-center gap-1 mt-3" style={{ justifyContent: 'center' }}>
            {store && (
              <Link to={`/store/${store.id}`} className="btn btn--secondary">Continue shopping</Link>
            )}
            <Link to="/" className="btn btn--primary">Back to MarketMate AI</Link>
          </div>
        </div>
      </div>
    );
  }

  if (!cart.length) {
    return (
      <div className="checkout-screen">
        <div className="checkout-card">
          <EmptyState
            icon="🛒"
            title="Your cart is empty"
            message="Add some products before checking out."
            action={
              store ? (
                <Link to={`/store/${store.id}`} className="btn btn--primary">Browse products</Link>
              ) : (
                <Link to="/" className="btn btn--primary">Go home</Link>
              )
            }
          />
        </div>
      </div>
    );
  }

  return (
    <div className="checkout-screen">
      <div className="checkout-layout">
        <div className="checkout-card">
          <div className="checkout-steps" aria-hidden="true">
            <span className={step >= 1 ? 'on' : ''}>1 · Delivery</span>
            <span className={step >= 2 ? 'on' : ''}>2 · Review</span>
          </div>

          <h1 className="checkout-title">Checkout</h1>
          {store && <p className="muted small mt-0">Buying from <strong>{store.name}</strong></p>}

          {step === 1 && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (validate()) setStep(2);
              }}
              noValidate
            >
              <div className="form-row">
                <div className="field">
                  <label className="field__label" htmlFor="cname">Full name *</label>
                  <input id="cname" className={`input${errors.customer_name ? ' input--error' : ''}`} value={form.customer_name} onChange={set('customer_name')} autoComplete="name" />
                  {errors.customer_name && <div className="field__error">{errors.customer_name}</div>}
                </div>
                <div className="field">
                  <label className="field__label" htmlFor="cphone">Phone *</label>
                  <input id="cphone" className={`input${errors.delivery_phone ? ' input--error' : ''}`} value={form.delivery_phone} onChange={set('delivery_phone')} placeholder="+91 98765 43210" autoComplete="tel" />
                  {errors.delivery_phone && <div className="field__error">{errors.delivery_phone}</div>}
                </div>
              </div>

              <div className="field">
                <label className="field__label" htmlFor="cemail">Email (optional)</label>
                <input id="cemail" type="email" className={`input${errors.customer_email ? ' input--error' : ''}`} value={form.customer_email} onChange={set('customer_email')} autoComplete="email" />
                {errors.customer_email && <div className="field__error">{errors.customer_email}</div>}
                <div className="field__hint">Used for order confirmation and review verification.</div>
              </div>

              <div className="field">
                <label className="field__label" htmlFor="caddr">Delivery address *</label>
                <textarea id="caddr" className={`textarea${errors.delivery_address ? ' input--error' : ''}`} value={form.delivery_address} onChange={set('delivery_address')} placeholder="Flat / house, street, area" />
                {errors.delivery_address && <div className="field__error">{errors.delivery_address}</div>}
              </div>

              <div className="form-row">
                <div className="field">
                  <label className="field__label" htmlFor="ccity">City *</label>
                  <input id="ccity" className={`input${errors.delivery_city ? ' input--error' : ''}`} value={form.delivery_city} onChange={set('delivery_city')} />
                  {errors.delivery_city && <div className="field__error">{errors.delivery_city}</div>}
                </div>
                <div className="field">
                  <label className="field__label" htmlFor="cpay">Payment method</label>
                  <select id="cpay" className="select" value={form.payment_method} onChange={set('payment_method')}>
                    <option value="COD">Cash on Delivery</option>
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                  </select>
                </div>
              </div>

              <div className="form-row">
                <div className="field">
                  <label className="field__label" htmlFor="cref">Referral code (optional)</label>
                  <input id="cref" className="input" value={form.referral_code} onChange={set('referral_code')} placeholder="e.g. ANANYA50" />
                </div>
                <div className="field">
                  <label className="field__label" htmlFor="cpts">Redeem loyalty points</label>
                  <input id="cpts" type="number" min="0" step="10" className="input" value={form.redeem_points} onChange={set('redeem_points')} />
                  <div className="field__hint">1 point = ₹1. Capped at 20% of the order.</div>
                </div>
              </div>

              <div className="field">
                <label className="field__label" htmlFor="cnotes">Order notes (optional)</label>
                <input id="cnotes" className="input" value={form.notes} onChange={set('notes')} placeholder="Gate code, preferred delivery time…" />
              </div>

              <div className="flex gap-1">
                {store && <Link to={`/store/${store.id}`} className="btn btn--ghost">← Back to store</Link>}
                <button type="submit" className="btn btn--primary" style={{ flex: 1 }}>
                  Review order
                </button>
              </div>
            </form>
          )}

          {step === 2 && (
            <div>
              <div className="checkout-review">
                <div className="flex-between"><span className="muted">Name</span><strong className="small">{form.customer_name}</strong></div>
                <div className="flex-between"><span className="muted">Phone</span><strong className="small">{form.delivery_phone}</strong></div>
                <div className="flex-between"><span className="muted">Deliver to</span><strong className="small right" style={{ maxWidth: '60%' }}>{form.delivery_address}, {form.delivery_city}</strong></div>
                <div className="flex-between"><span className="muted">Payment</span><span className="badge badge--green">{form.payment_method}</span></div>
                {form.referral_code && (
                  <div className="flex-between"><span className="muted">Referral</span><strong className="small">{form.referral_code}</strong></div>
                )}
              </div>

              <h3 className="mt-3">Items</h3>
              <div className="checkout-items">
                {cart.map((i) => (
                  <div key={i.id} className="cart-row">
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <strong className="small">{i.name}</strong>
                      <div className="tiny muted">{inr(i.price)} × {i.quantity}</div>
                    </div>
                    <div className="qty">
                      <button type="button" onClick={() => setQty(i.id, i.quantity - 1)} aria-label="Decrease">−</button>
                      <span>{i.quantity}</span>
                      <button type="button" onClick={() => setQty(i.id, i.quantity + 1)} aria-label="Increase">+</button>
                    </div>
                    <strong className="small mono" style={{ width: 90, textAlign: 'right' }}>
                      {inr(i.price * i.quantity)}
                    </strong>
                  </div>
                ))}
              </div>

              <div className="flex gap-1 mt-3">
                <button type="button" className="btn btn--ghost" onClick={() => setStep(1)}>← Edit details</button>
                <button type="button" className="btn btn--primary" style={{ flex: 1 }} onClick={placeOrder} disabled={busy}>
                  {busy && <span className="btn__spinner" aria-hidden="true" />}
                  {busy ? 'Placing order…' : `Place order · ${inr(total)}`}
                </button>
              </div>
            </div>
          )}
        </div>

        <aside className="checkout-card checkout-summary">
          <h3>Order summary</h3>
          <div className="checkout-summary__lines">
            <div className="flex-between"><span className="muted">Subtotal</span><span className="mono">{inr(subtotal)}</span></div>
            {discount > 0 && (
              <div className="flex-between" style={{ color: 'var(--green-700)' }}>
                <span>Points discount</span><span className="mono">−{inr(discount)}</span>
              </div>
            )}
            <div className="flex-between">
              <span className="muted">Delivery</span>
              <span className="mono">{deliveryFee > 0 ? inr(deliveryFee) : 'Free'}</span>
            </div>
            {deliveryFee > 0 && (
              <div className="tiny muted">Free delivery on orders over ₹500</div>
            )}
          </div>
          <hr className="divider" />
          <div className="flex-between">
            <strong>Total</strong>
            <strong className="mono" style={{ fontSize: '1.3rem' }}>{inr(total)}</strong>
          </div>
          <div className="flex-center gap-1 mt-2">
            <UpiLogo size={22} />
            <RazorpayLogo size={22} />
            <span className="tiny muted">UPI, COD &amp; Razorpay supported</span>
          </div>
          <p className="tiny muted mt-1 mb-0">
            Your payment card details are never stored. Online payments are handled by the
            payment provider when configured by the store.
          </p>
        </aside>
      </div>
    </div>
  );
}
