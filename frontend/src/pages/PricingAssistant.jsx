import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import useApi, { useAction } from '../hooks/useApi';
import api from '../services/api';
import StatCard from '../components/StatCard';
import EmptyState from '../components/EmptyState';

const inr = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const inr2 = (n) =>
  '₹' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const NUMERIC_FIELDS = [
  'production_cost',
  'packaging_cost',
  'delivery_cost',
  'platform_fee_percent',
  'desired_margin_percent',
  'competitor_price',
  'current_price',
  'discount_percent',
];

const LIMITS = {
  platform_fee_percent: 100,
  desired_margin_percent: 99,
  discount_percent: 90,
};

const EMPTY_FORM = {
  production_cost: '',
  packaging_cost: '',
  delivery_cost: '',
  platform_fee_percent: '',
  desired_margin_percent: '',
  competitor_price: '',
  current_price: '',
  discount_percent: '',
};

const LABELS = {
  production_cost: 'Production cost (₹)',
  packaging_cost: 'Packaging cost (₹)',
  delivery_cost: 'Delivery cost (₹)',
  platform_fee_percent: 'Platform fee (%)',
  desired_margin_percent: 'Desired margin (%)',
  competitor_price: 'Competitor price (₹, optional)',
  current_price: 'Your current price (₹, optional)',
  discount_percent: 'Planned discount (%)',
};

const HINTS = {
  production_cost: 'Raw material + labour per unit. Required.',
  packaging_cost: 'Box, label, tape per unit.',
  delivery_cost: 'Shipping or fuel cost per unit.',
  platform_fee_percent: 'Marketplace / payment fee charged on the sale price.',
  desired_margin_percent: 'Profit you want, as a share of the selling price.',
  competitor_price: 'Used only to compare — never to change your price.',
  current_price: 'Your listed price today, so we can show the gap.',
  discount_percent: 'Optional promo cut applied on top of the suggested price.',
};

function validate(form) {
  const errs = {};
  NUMERIC_FIELDS.forEach((k) => {
    const raw = String(form[k] ?? '').trim();
    if (raw === '') return;
    const v = Number(raw);
    if (Number.isNaN(v)) {
      errs[k] = 'Enter a valid number';
      return;
    }
    if (v < 0) {
      errs[k] = 'Must be 0 or more';
      return;
    }
    if (LIMITS[k] !== undefined && v > LIMITS[k]) {
      errs[k] = `Must be ${LIMITS[k]} or less`;
    }
  });
  if (String(form.production_cost).trim() === '') {
    errs.production_cost = 'Production cost is required';
  }
  return errs;
}

function buildBody(form) {
  const body = {};
  NUMERIC_FIELDS.forEach((k) => {
    const raw = String(form[k] ?? '').trim();
    if (raw !== '') body[k] = Number(raw);
  });
  if (body.production_cost === undefined) body.production_cost = 0;
  return body;
}

function NumField({ name, value, error, onChange }) {
  return (
    <div className="field">
      <label className="field__label" htmlFor={`price-${name}`}>
        {LABELS[name]}
      </label>
      <input
        id={`price-${name}`}
        className={`input${error ? ' input--error' : ''}`}
        type="number"
        inputMode="decimal"
        min="0"
        step="any"
        placeholder="0"
        value={value}
        onChange={(e) => onChange(name, e.target.value)}
      />
      {!error && <div className="field__hint">{HINTS[name]}</div>}
      {error && <div className="field__error">{error}</div>}
    </div>
  );
}

const calculatePricing = (body) => api.post('/recommendations/pricing', body);

export default function PricingAssistant() {
  const { activeBusiness } = useAuth();
  const toast = useToast();
  const bid = activeBusiness?.id;

  const productsApi = useApi(
    bid ? '/products' : null,
    { business_id: bid },
    { enabled: Boolean(bid) }
  );

  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [result, setResult] = useState(null);
  const [selectedProduct, setSelectedProduct] = useState('');
  const { run, busy, error } = useAction(calculatePricing);

  const setField = (name, v) => {
    setForm((f) => ({ ...f, [name]: v }));
    setErrors((e) => {
      if (!e[name]) return e;
      const next = { ...e };
      delete next[name];
      return next;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errs = validate(form);
    setErrors(errs);
    if (Object.keys(errs).length > 0) {
      toast.warning('Check the highlighted fields before calculating');
      return;
    }
    try {
      const res = await run(buildBody(form));
      setResult(res);
    } catch (err) {
      toast.fromError(err, 'Could not calculate pricing');
    }
  };

  const prefillFromProduct = (productId) => {
    setSelectedProduct(productId);
    if (!productId) return;
    const p = (productsApi.data || []).find((x) => x.id === productId);
    if (!p) return;
    setForm((f) => ({
      ...f,
      current_price: p.price ?? f.current_price,
      production_cost: p.production_cost ?? f.production_cost,
      packaging_cost: p.packaging_cost ?? f.packaging_cost,
      delivery_cost: p.delivery_cost ?? f.delivery_cost,
    }));
    setResult(null);
    setErrors({});
    toast.info(`Costs and price loaded from ${p.name}`);
  };

  const currentPrice = result && result.current_price != null ? result.current_price : null;
  const competitorPrice =
    result && result.competitor_price != null ? result.competitor_price : null;

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <h1>Pricing assistant</h1>
          <p>
            Deterministic break-even and margin maths from the costs you enter — no stored product
            price is ever changed automatically.
          </p>
        </div>
        <div className="page-head__actions">
          <Link to="/app/products" className="btn btn--ghost">
            My products
          </Link>
        </div>
      </div>

      <div className="grid grid--2">
        <section className="card">
          <div className="card__header">
            <div>
              <h2 className="card__title">Cost &amp; margin inputs</h2>
              <p className="card__subtitle">Everything below stays on this page until you calculate</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} noValidate>
            <div className="form-row">
              <NumField
                name="production_cost"
                value={form.production_cost}
                error={errors.production_cost}
                onChange={setField}
              />
              <NumField
                name="packaging_cost"
                value={form.packaging_cost}
                error={errors.packaging_cost}
                onChange={setField}
              />
            </div>
            <div className="form-row">
              <NumField
                name="delivery_cost"
                value={form.delivery_cost}
                error={errors.delivery_cost}
                onChange={setField}
              />
              <NumField
                name="platform_fee_percent"
                value={form.platform_fee_percent}
                error={errors.platform_fee_percent}
                onChange={setField}
              />
            </div>
            <div className="form-row">
              <NumField
                name="desired_margin_percent"
                value={form.desired_margin_percent}
                error={errors.desired_margin_percent}
                onChange={setField}
              />
              <NumField
                name="discount_percent"
                value={form.discount_percent}
                error={errors.discount_percent}
                onChange={setField}
              />
            </div>
            <div className="form-row">
              <NumField
                name="current_price"
                value={form.current_price}
                error={errors.current_price}
                onChange={setField}
              />
              <NumField
                name="competitor_price"
                value={form.competitor_price}
                error={errors.competitor_price}
                onChange={setField}
              />
            </div>

            <div className="flex gap-1">
              <button type="submit" className="btn btn--primary" disabled={busy}>
                {busy && <span className="btn__spinner" aria-hidden="true" />}
                {busy ? 'Calculating…' : 'Calculate'}
              </button>
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => {
                  setForm(EMPTY_FORM);
                  setErrors({});
                  setResult(null);
                  setSelectedProduct('');
                }}
                disabled={busy}
              >
                Reset
              </button>
            </div>

            {error && (
              <div className="alert alert--error mt-3" role="alert">
                {error.message}
              </div>
            )}
          </form>
        </section>

        <section className="card">
          <div className="card__header">
            <div>
              <h2 className="card__title">Prefill from a product</h2>
              <p className="card__subtitle">Optional — pulls your saved cost fields into the form</p>
            </div>
          </div>

          {!bid && (
            <EmptyState
              icon="▦"
              title="Set up your business first"
              message="Product prefill needs a business profile. The calculator above still works without one."
              action={
                <Link to="/app/business" className="btn btn--primary">
                  Create business profile
                </Link>
              }
            />
          )}

          {bid && productsApi.loading && <div className="skeleton" style={{ height: 60 }} />}
          {bid && productsApi.error && (
            <div className="alert alert--error" role="alert">
              {productsApi.error.message}
            </div>
          )}
          {bid && !productsApi.loading && !productsApi.error && (
            <>
              {(productsApi.data || []).length === 0 ? (
                <p className="muted small mb-0">
                  No products yet — add one first, or type the costs manually.
                </p>
              ) : (
                <div className="field mb-0">
                  <label className="field__label" htmlFor="price-product">
                    Choose a product
                  </label>
                  <select
                    id="price-product"
                    className="select"
                    value={selectedProduct}
                    onChange={(e) => prefillFromProduct(e.target.value)}
                  >
                    <option value="">Select a product…</option>
                    {(productsApi.data || []).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {inr(p.price)}
                      </option>
                    ))}
                  </select>
                  <div className="field__hint">
                    Loads price and any stored production / packaging / delivery costs. Nothing is
                    saved until you press Calculate, and nothing is written back to the product.
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {!result && !busy && (
        <p className="muted small mt-3 mb-0">
          Enter your costs and press Calculate to see break-even, suggested and discounted prices.
        </p>
      )}

      {result && (
        <section className="card mt-3">
          <div className="card__header">
            <div>
              <h2 className="card__title">Suggested pricing</h2>
              <p className="card__subtitle">
                Currency: {result.currency || 'INR'} · every figure below comes straight from the
                calculation you just ran
              </p>
            </div>
          </div>

          {(result.warnings || []).map((w, i) => (
            <div key={`w-${i}`} className="alert alert--warning" role="alert">
              <strong>Warning</strong>
              {w}
            </div>
          ))}

          {(result.notes || []).map((n, i) => (
            <div key={`n-${i}`} className="alert alert--info" role="alert">
              {n}
            </div>
          ))}

          <div className="grid grid--3 mt-2">
            <StatCard label="Total unit cost" value={inr2(result.total_cost)} sub="Production + packaging + delivery" />
            <StatCard label="Break-even price" value={inr2(result.break_even_price)} sub="Covers cost + platform fee" />
            <StatCard
              label="Suggested price"
              value={inr2(result.suggested_price)}
              sub={`At ${result.inputs?.desired_margin_percent ?? 0}% desired margin`}
            />
            <StatCard
              label="Discounted price"
              value={inr2(result.discounted_price)}
              sub={`After ${result.inputs?.discount_percent ?? 0}% discount`}
            />
            <StatCard
              label="Profit at suggested"
              value={inr2(result.profit_at_suggested)}
              sub={`Margin ${result.margin_at_suggested ?? 0}%`}
            />
            <StatCard
              label="Profit at discounted"
              value={inr2(result.profit_at_discounted)}
              sub={`Margin ${result.margin_at_discounted ?? 0}%`}
            />
          </div>

          {currentPrice != null && (
            <div className="grid grid--3 mt-3">
              <StatCard
                label="Your current price"
                value={inr2(currentPrice)}
                sub={`Current margin ${result.current_margin ?? 0}%`}
              />
              <StatCard
                label="Profit at current price"
                value={inr2(result.current_profit)}
                sub="After cost and platform fee"
              />
              <StatCard
                label="Price gap vs suggestion"
                value={(result.price_gap > 0 ? '+' : '') + inr2(result.price_gap || 0)}
                sub={
                  result.price_gap > 0
                    ? 'You are below the suggested price'
                    : result.price_gap < 0
                      ? 'You are above the suggested price'
                      : 'You match the suggested price'
                }
                alert={result.price_gap < 0}
              />
            </div>
          )}

          {competitorPrice != null && (
            <div className="alert alert--info mt-3" role="alert">
              <strong>Competitor comparison</strong>
              Their listed price is {inr2(competitorPrice)}. Your suggested price is{' '}
              {inr2(Math.abs((result.suggested_price || 0) - competitorPrice))}{' '}
              {(result.suggested_price || 0) >= competitorPrice ? 'above' : 'below'} it — this is
              shown for context only and never changes your price.
            </div>
          )}

          <p className="muted small mt-3 mb-0">
            Note: this is a planning calculation. No stored product price is ever changed
            automatically — update a product manually on the Products page if you want to adopt a
            new price.
          </p>
        </section>
      )}
    </>
  );
}
