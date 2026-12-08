import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import useApi from '../hooks/useApi';
import api from '../services/api';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import EmptyState from '../components/EmptyState';
import StatCard from '../components/StatCard';
import HomemadeProductVisual from '../components/HomemadeProductVisual';
import { safeImageSrc } from '../utils/safeUrl';

const inr = (n) =>
  '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });

const EMPTY_FORM = {
  name: '',
  category_id: '',
  price: '',
  production_cost: '',
  packaging_cost: '',
  delivery_cost: '',
  stock: '',
  low_stock_threshold: '5',
  description: '',
  short_description: '',
  ingredients: '',
  additional_info: '',
  weight: '',
  manufacturing_date: '',
  expiry_date: '',
  tags: '',
  is_available: true,
  is_published: false,
};

function rowToForm(p) {
  const day = (v) => (v ? String(v).slice(0, 10) : '');
  return {
    name: p.name || '',
    category_id: p.category_id || '',
    price: String(p.price ?? ''),
    production_cost: String(p.production_cost ?? ''),
    packaging_cost: String(p.packaging_cost ?? ''),
    delivery_cost: String(p.delivery_cost ?? ''),
    stock: String(p.stock ?? 0),
    low_stock_threshold: String(p.low_stock_threshold ?? 5),
    description: p.description || '',
    short_description: p.short_description || '',
    ingredients: p.ingredients || '',
    additional_info: p.additional_info || '',
    weight: p.weight || '',
    manufacturing_date: day(p.manufacturing_date),
    expiry_date: day(p.expiry_date),
    tags: (p.tags || []).join(', '),
    is_available: Boolean(p.is_available),
    is_published: Boolean(p.is_published),
  };
}

function toPayload(f) {
  return {
    name: f.name.trim(),
    price: Number(f.price),
    production_cost: Number(f.production_cost) || 0,
    packaging_cost: Number(f.packaging_cost) || 0,
    delivery_cost: Number(f.delivery_cost) || 0,
    stock: Math.max(0, Math.round(Number(f.stock) || 0)),
    low_stock_threshold: Math.max(0, Math.round(Number(f.low_stock_threshold) || 0)),
    category_id: f.category_id || null,
    description: f.description || null,
    short_description: f.short_description || null,
    ingredients: f.ingredients || null,
    additional_info: f.additional_info || null,
    weight: f.weight || null,
    manufacturing_date: f.manufacturing_date || null,
    expiry_date: f.expiry_date || null,
    tags: String(f.tags || '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean),
    is_available: Boolean(f.is_available),
    is_published: Boolean(f.is_published),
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

export default function Products() {
  const { activeBusiness } = useAuth();
  const bid = activeBusiness?.id;
  const toast = useToast();

  const [tab, setTab] = useState('all');
  const [q, setQ] = useState('');
  const [dq, setDq] = useState('');
  const [catFilter, setCatFilter] = useState('');

  useEffect(() => {
    const t = setTimeout(() => setDq(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  const {
    data: products,
    loading,
    error,
    refetch,
  } = useApi(
    bid ? '/products' : null,
    {
      business_id: bid,
      q: dq || undefined,
      category_id: catFilter || undefined,
      per_page: 100,
    },
    { enabled: Boolean(bid) }
  );

  const { data: categories, refetch: refetchCats } = useApi(
    bid ? '/products/categories' : null,
    { business_id: bid },
    { enabled: Boolean(bid) }
  );

  const { data: alerts, refetch: refetchAlerts } = useApi(
    bid ? '/products/alerts/low-stock' : null,
    null,
    { enabled: Boolean(bid) }
  );

  const list = products || [];
  const cats = categories || [];
  const catMap = Object.fromEntries(cats.map((c) => [c.id, c.name]));
  const lowCount = list.filter((p) => p.low_stock).length;
  const outCount = list.filter((p) => p.out_of_stock).length;
  const stockValue = list.reduce(
    (s, p) => s + (Number(p.price) || 0) * (Number(p.stock) || 0),
    0
  );

  const lowList = (alerts?.low_stock || []).filter((p) => !bid || p.business_id === bid);
  const outList = (alerts?.out_of_stock || []).filter((p) => !bid || p.business_id === bid);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [catDelete, setCatDelete] = useState(null);

  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catBusy, setCatBusy] = useState(false);

  const fileRef = useRef(null);
  const [uploadFor, setUploadFor] = useState(null);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const price = Number(form.price) || 0;
  const unitCost =
    (Number(form.production_cost) || 0) +
    (Number(form.packaging_cost) || 0) +
    (Number(form.delivery_cost) || 0);
  const profit = price - unitCost;
  const margin = price ? (profit / price) * 100 : 0;

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormErrors({});
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(p) {
    setEditing(p);
    setForm(rowToForm(p));
    setFormErrors({});
    setFormError(null);
    setModalOpen(true);
  }

  function validate() {
    const e = {};
    if (form.name.trim().length < 2) e.name = 'Enter a name of at least 2 characters.';
    if (form.price === '' || Number.isNaN(Number(form.price)) || Number(form.price) < 0) {
      e.price = 'Enter a valid price (₹0 or more).';
    }
    if (Number(form.stock || 0) < 0) e.stock = 'Stock cannot be negative.';
    if (Number(form.low_stock_threshold || 0) < 0) {
      e.low_stock_threshold = 'Threshold cannot be negative.';
    }
    setFormErrors(e);
    return Object.keys(e).length === 0;
  }

  async function saveProduct(ev) {
    ev.preventDefault();
    setFormError(null);
    if (!validate()) return;
    setSaving(true);
    try {
      const payload = toPayload(form);
      if (editing) await api.put(`/products/${editing.id}`, payload);
      else await api.post('/products', { ...payload, business_id: bid });
      toast.success(editing ? 'Product updated' : 'Product added');
      setModalOpen(false);
      refetch();
      refetchAlerts();
    } catch (err) {
      setFormError(err);
    } finally {
      setSaving(false);
    }
  }

  async function toggleAvailable(p) {
    try {
      await api.put(`/products/${p.id}`, {
        ...toPayload(rowToForm(p)),
        is_available: !p.is_available,
      });
      toast.success(
        p.is_available ? `${p.name} hidden from buyers` : `${p.name} is available again`
      );
      refetch();
    } catch (err) {
      toast.fromError(err, 'Could not update availability');
    }
  }

  function pickImage(p) {
    setUploadFor(p);
    if (fileRef.current) fileRef.current.click();
  }

  async function onImageChange(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file || !uploadFor) return;
    try {
      const res = await api.upload(`/products/${uploadFor.id}/image`, file);
      setEditing((cur) => (cur && cur.id === uploadFor.id ? res.product : cur));
      toast.success('Image uploaded');
      refetch();
    } catch (err) {
      toast.fromError(err, 'Image upload failed');
    }
  }

  async function confirmDelete() {
    await api.del(`/products/${deleteTarget.id}`);
    toast.success('Product deleted');
    setDeleteTarget(null);
    refetch();
    refetchAlerts();
  }

  async function addCategory(ev) {
    ev.preventDefault();
    if (catName.trim().length < 1) {
      toast.error('Enter a category name');
      return;
    }
    setCatBusy(true);
    try {
      await api.post('/products/categories', {
        business_id: bid,
        name: catName.trim(),
        description: catDesc.trim() || null,
      });
      toast.success('Category added');
      setCatName('');
      setCatDesc('');
      refetchCats();
    } catch (err) {
      toast.fromError(err, 'Could not add category');
    } finally {
      setCatBusy(false);
    }
  }

  async function confirmCatDelete() {
    await api.del(`/products/categories/${catDelete.id}`);
    toast.success('Category deleted');
    setCatDelete(null);
    refetchCats();
    refetch();
  }

  if (!bid) {
    return (
      <EmptyState
        icon="▤"
        title="Set up your business first"
        message="Products belong to a business profile. Create yours to start building your catalogue."
        action={
          <Link to="/app/business" className="btn btn--primary">
            Create business profile
          </Link>
        }
      />
    );
  }

  const filtered = list;

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <h1>Products</h1>
          <p>
            {activeBusiness.name} · prices, costs and stock kept in sync with every order
          </p>
        </div>
      </div>

      <div className="tabs" role="tablist">
        <button
          type="button"
          className={`tab${tab === 'all' ? ' active' : ''}`}
          onClick={() => setTab('all')}
        >
          All products ({list.length})
        </button>
        <button
          type="button"
          className={`tab${tab === 'categories' ? ' active' : ''}`}
          onClick={() => setTab('categories')}
        >
          Categories ({cats.length})
        </button>
        <button
          type="button"
          className={`tab${tab === 'alerts' ? ' active' : ''}`}
          onClick={() => setTab('alerts')}
        >
          Stock alerts ({lowCount + outCount})
        </button>
      </div>

      {tab === 'all' && (
        <>
          <div className="flex gap-1 wrap mb-2" style={{ alignItems: 'center' }}>
            <input
              className="input"
              placeholder="Search products…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              style={{ flex: '1 1 260px', maxWidth: 420 }}
              aria-label="Search products"
            />
            <select
              className="select"
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              style={{ flex: '0 1 220px' }}
              aria-label="Filter by category"
            >
              <option value="">All categories</option>
              {cats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <button type="button" className="btn btn--primary" onClick={openCreate}>
              + Add product
            </button>
          </div>

          <div className="grid grid--4 mb-3">
            <StatCard label="Products" value={loading ? '…' : list.length} sub="In this catalogue" />
            <StatCard
              label="Low stock"
              value={loading ? '…' : lowCount}
              sub="At or below threshold"
              alert={lowCount > 0}
            />
            <StatCard
              label="Out of stock"
              value={loading ? '…' : outCount}
              sub="Cannot be ordered"
              alert={outCount > 0}
            />
            <StatCard
              label="Stock value"
              value={loading ? '…' : inr(stockValue)}
              sub="Stock × selling price"
            />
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

          {!loading && filtered.length === 0 && (
            <EmptyState
              icon="◎"
              title={q || catFilter ? 'No products match your filters' : 'No products yet'}
              message={
                q || catFilter
                  ? 'Try a different search term or clear the category filter.'
                  : 'Add your first product with real costs so profit and margin can be tracked.'
              }
              action={
                q || catFilter ? (
                  <button
                    type="button"
                    className="btn btn--secondary"
                    onClick={() => {
                      setQ('');
                      setCatFilter('');
                    }}
                  >
                    Clear filters
                  </button>
                ) : (
                  <button type="button" className="btn btn--primary" onClick={openCreate}>
                    Add product
                  </button>
                )
              }
            />
          )}

          {!loading && filtered.length > 0 && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Image</th>
                    <th>Product</th>
                    <th>Category</th>
                    <th className="th-num">Price</th>
                    <th className="th-num">Cost</th>
                    <th className="th-num">Margin</th>
                    <th>Stock</th>
                    <th>Available</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          title="Upload or replace image"
                          onClick={() => pickImage(p)}
                          style={{
                            padding: 0,
                            width: 46,
                            height: 46,
                            border: '1.5px dashed var(--cream-400)',
                            borderRadius: 10,
                            overflow: 'hidden',
                          }}
                        >
                          {safeImageSrc(p.image_url) ? (
                            <img
                              src={safeImageSrc(p.image_url)}
                              alt={p.name}
                              referrerPolicy="no-referrer"
                              style={{ width: 44, height: 44, objectFit: 'cover' }}
                            />
                          ) : (
                            <HomemadeProductVisual
                              name={p.name}
                              categoryName={catMap[p.category_id]}
                              tags={p.tags}
                              compact
                              style={{ width: 44, height: 44 }}
                            />
                          )}
                        </button>
                      </td>
                      <td>
                        <strong>{p.name}</strong>
                        {p.short_description && (
                          <div className="tiny muted">{p.short_description}</div>
                        )}
                        {p.is_loss_making && (
                          <span className="badge badge--red">Loss-making</span>
                        )}
                      </td>
                      <td>
                        {p.category_id ? (
                          <span className="badge badge--grey">
                            {catMap[p.category_id] || 'Unassigned'}
                          </span>
                        ) : (
                          <span className="muted tiny">—</span>
                        )}
                      </td>
                      <td className="td-num mono">
                        <strong>{inr(p.price)}</strong>
                      </td>
                      <td className="td-num mono muted">{inr(p.total_cost)}</td>
                      <td className="td-num mono">
                        <span
                          className={`badge ${
                            p.is_loss_making ? 'badge--red' : 'badge--green'
                          }`}
                        >
                          {Number(p.profit_margin_percent || 0).toFixed(1)}%
                        </span>
                      </td>
                      <td>
                        {p.out_of_stock ? (
                          <span className="badge badge--red">Out of stock</span>
                        ) : p.low_stock ? (
                          <span className="badge badge--amber">{p.stock} left (low)</span>
                        ) : (
                          <span className="badge badge--green">{p.stock} in stock</span>
                        )}
                      </td>
                      <td>
                        <label className="checkbox-row" style={{ gap: 6 }}>
                          <input
                            type="checkbox"
                            checked={Boolean(p.is_available)}
                            onChange={() => toggleAvailable(p)}
                          />
                          <span className="tiny muted">
                            {p.is_available ? 'Shown' : 'Hidden'}
                          </span>
                        </label>
                      </td>
                      <td>
                        <div className="flex gap-1">
                          <button
                            type="button"
                            className="btn btn--secondary btn--sm"
                            onClick={() => openEdit(p)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn--ghost btn--sm"
                            onClick={() => setDeleteTarget(p)}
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

      {tab === 'categories' && (
        <div className="grid grid--2">
          <section className="card">
            <div className="card__header">
              <div>
                <h2 className="card__title">Add a category</h2>
                <p className="card__subtitle">Group products for easier browsing</p>
              </div>
            </div>
            <form onSubmit={addCategory}>
              <Field label="Category name *">
                <input
                  className="input"
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="e.g. Pickles"
                  maxLength={80}
                />
              </Field>
              <Field label="Description">
                <textarea
                  className="textarea"
                  value={catDesc}
                  onChange={(e) => setCatDesc(e.target.value)}
                  rows={3}
                  placeholder="What belongs in this category?"
                />
              </Field>
              <button type="submit" className="btn btn--primary" disabled={catBusy}>
                {catBusy && <span className="btn__spinner" aria-hidden="true" />}
                Add category
              </button>
            </form>
          </section>

          <section className="card">
            <div className="card__header">
              <div>
                <h2 className="card__title">Your categories</h2>
                <p className="card__subtitle">{cats.length} in this business</p>
              </div>
            </div>
            {cats.length === 0 && (
              <p className="muted small mb-0">No categories yet — add one on the left.</p>
            )}
            {cats.map((c) => (
              <div
                key={c.id}
                className="flex-between mb-1"
                style={{ paddingBottom: 8, borderBottom: '1px solid var(--cream-200)' }}
              >
                <div>
                  <strong className="small">{c.name}</strong>
                  <div className="tiny muted">
                    {c.description || 'No description'} ·{' '}
                    {list.filter((p) => p.category_id === c.id).length} products
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => setCatDelete(c)}
                >
                  Delete
                </button>
              </div>
            ))}
          </section>
        </div>
      )}

      {tab === 'alerts' && (
        <div className="grid grid--2">
          <section className="card">
            <div className="card__header">
              <div>
                <h2 className="card__title">Out of stock</h2>
                <p className="card__subtitle">These cannot be ordered right now</p>
              </div>
              <span className="badge badge--red">{outList.length}</span>
            </div>
            {outList.length === 0 && (
              <p className="muted small mb-0">Nothing is out of stock.</p>
            )}
            {outList.map((p) => (
              <div
                key={p.id}
                className="flex-between mb-1"
                style={{ paddingBottom: 8, borderBottom: '1px solid var(--cream-200)' }}
              >
                <div>
                  <strong className="small">{p.name}</strong>
                  <div className="tiny muted">{inr(p.price)} · threshold {p.low_stock_threshold ?? 5}</div>
                </div>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => openEdit(p)}
                >
                  Restock
                </button>
              </div>
            ))}
          </section>

          <section className="card">
            <div className="card__header">
              <div>
                <h2 className="card__title">Low stock</h2>
                <p className="card__subtitle">At or below your threshold</p>
              </div>
              <span className="badge badge--amber">{lowList.length}</span>
            </div>
            {lowList.length === 0 && (
              <p className="muted small mb-0">All products are comfortably in stock.</p>
            )}
            {lowList.map((p) => (
              <div
                key={p.id}
                className="flex-between mb-1"
                style={{ paddingBottom: 8, borderBottom: '1px solid var(--cream-200)' }}
              >
                <div>
                  <strong className="small">{p.name}</strong>
                  <div className="tiny muted">
                    {inr(p.price)} · threshold {p.low_stock_threshold ?? 5}
                  </div>
                </div>
                <div className="flex-center gap-1">
                  <span className="badge badge--amber">{p.stock} left</span>
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={() => openEdit(p)}
                  >
                    Adjust
                  </button>
                </div>
              </div>
            ))}
          </section>
        </div>
      )}

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={onImageChange}
      />

      <Modal
        open={modalOpen}
        title={editing ? `Edit ${editing.name}` : 'Add product'}
        onClose={() => setModalOpen(false)}
        wide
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
              form="product-form"
              className="btn btn--primary"
              disabled={saving}
            >
              {saving && <span className="btn__spinner" aria-hidden="true" />}
              {editing ? 'Save changes' : 'Add product'}
            </button>
          </>
        }
      >
        <form id="product-form" onSubmit={saveProduct}>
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
            <Field label="Product name *" error={formErrors.name}>
              <input
                className={`input${formErrors.name ? ' input--error' : ''}`}
                value={form.name}
                onChange={(e) => set('name', e.target.value)}
                placeholder="e.g. Mango pickle 250g"
                maxLength={200}
              />
            </Field>
            <Field label="Category">
              <select
                className="select"
                value={form.category_id}
                onChange={(e) => set('category_id', e.target.value)}
              >
                <option value="">No category</option>
                {cats.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <div className="form-row">
            <Field label="Selling price (₹) *" error={formErrors.price}>
              <input
                type="number"
                min="0"
                step="0.01"
                className={`input${formErrors.price ? ' input--error' : ''}`}
                value={form.price}
                onChange={(e) => set('price', e.target.value)}
              />
            </Field>
            <Field label="Production cost (₹)">
              <input
                type="number"
                min="0"
                step="0.01"
                className="input"
                value={form.production_cost}
                onChange={(e) => set('production_cost', e.target.value)}
              />
            </Field>
            <Field label="Packaging cost (₹)">
              <input
                type="number"
                min="0"
                step="0.01"
                className="input"
                value={form.packaging_cost}
                onChange={(e) => set('packaging_cost', e.target.value)}
              />
            </Field>
            <Field label="Delivery cost (₹)">
              <input
                type="number"
                min="0"
                step="0.01"
                className="input"
                value={form.delivery_cost}
                onChange={(e) => set('delivery_cost', e.target.value)}
              />
            </Field>
          </div>

          <div className={`alert ${profit < 0 ? 'alert--error' : 'alert--success'} mb-2`} role="status">
            <div>
              <strong>
                Profit {inr(profit)} · Margin {margin.toFixed(1)}%
              </strong>
              {profit < 0
                ? ' This product loses money at the current price — raise the price or cut costs.'
                : ` Per unit after production, packaging and delivery (${inr(unitCost)} cost).`}
            </div>
          </div>

          <div className="form-row">
            <Field label="Stock on hand" error={formErrors.stock}>
              <input
                type="number"
                min="0"
                step="1"
                className={`input${formErrors.stock ? ' input--error' : ''}`}
                value={form.stock}
                onChange={(e) => set('stock', e.target.value)}
              />
            </Field>
            <Field
              label="Low-stock threshold"
              error={formErrors.low_stock_threshold}
              hint="Alerts appear when stock falls to this level"
            >
              <input
                type="number"
                min="0"
                step="1"
                className={`input${formErrors.low_stock_threshold ? ' input--error' : ''}`}
                value={form.low_stock_threshold}
                onChange={(e) => set('low_stock_threshold', e.target.value)}
              />
            </Field>
            <Field label="Weight / size">
              <input
                className="input"
                value={form.weight}
                onChange={(e) => set('weight', e.target.value)}
                placeholder="e.g. 250 g"
                maxLength={60}
              />
            </Field>
          </div>

          <Field label="Short description">
            <input
              className="input"
              value={form.short_description}
              onChange={(e) => set('short_description', e.target.value)}
              placeholder="One line for cards and the storefront"
              maxLength={300}
            />
          </Field>

          <Field label="Full description">
            <textarea
              className="textarea"
              value={form.description}
              onChange={(e) => set('description', e.target.value)}
              rows={3}
              placeholder="How it's made, taste, usage…"
            />
          </Field>

          <div className="form-row">
            <Field label="Ingredients">
              <textarea
                className="textarea"
                value={form.ingredients}
                onChange={(e) => set('ingredients', e.target.value)}
                rows={3}
                placeholder="Comma-separated list"
              />
            </Field>
            <Field label="Additional info">
              <textarea
                className="textarea"
                value={form.additional_info}
                onChange={(e) => set('additional_info', e.target.value)}
                rows={3}
                placeholder="Storage, shelf life, allergens…"
              />
            </Field>
          </div>

          <div className="form-row">
            <Field label="Manufacturing date">
              <input
                type="date"
                className="input"
                value={form.manufacturing_date}
                onChange={(e) => set('manufacturing_date', e.target.value)}
              />
            </Field>
            <Field label="Expiry date">
              <input
                type="date"
                className="input"
                value={form.expiry_date}
                onChange={(e) => set('expiry_date', e.target.value)}
              />
            </Field>
          </div>

          <Field label="Tags" hint="Comma-separated, e.g. festive, sugar-free, gift">
            <input
              className="input"
              value={form.tags}
              onChange={(e) => set('tags', e.target.value)}
              placeholder="festive, sugar-free"
            />
          </Field>

          <div className="flex gap-2 wrap mb-2">
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={form.is_available}
                onChange={(e) => set('is_available', e.target.checked)}
              />
              <span>Available for sale</span>
            </label>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={form.is_published}
                onChange={(e) => set('is_published', e.target.checked)}
              />
              <span>Published to storefront</span>
            </label>
          </div>

          {editing && (
            <div className="divider" />
          )}

          {editing && (
            <div className="flex-center gap-2 wrap">
              <div
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: 12,
                  border: '1.5px dashed var(--cream-400)',
                  overflow: 'hidden',
                  display: 'grid',
                  placeItems: 'center',
                  background: 'var(--cream-100)',
                }}
              >
                {safeImageSrc(editing.image_url) ? (
                  <img
                    src={safeImageSrc(editing.image_url)}
                    alt={editing.name}
                    referrerPolicy="no-referrer"
                    style={{ width: 64, height: 64, objectFit: 'cover' }}
                  />
                ) : (
                  <HomemadeProductVisual
                    name={editing.name}
                    categoryName={catMap[editing.category_id]}
                    tags={editing.tags}
                    compact
                    style={{ width: 64, height: 64 }}
                  />
                )}
              </div>
              <div>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => pickImage(editing)}
                >
                  {editing.image_url ? 'Replace image' : 'Upload image'}
                </button>
                <div className="tiny muted mt-1">
                  PNG or JPG. Saved as soon as you pick the file.
                </div>
              </div>
            </div>
          )}
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete this product?"
        message={`“${deleteTarget?.name}” will be removed from your catalogue. Past orders keep their recorded line items.`}
        confirmLabel="Delete product"
        danger
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(catDelete)}
        title="Delete this category?"
        message={`“${catDelete?.name}” will be removed. Products keep their details but will show as unassigned.`}
        confirmLabel="Delete category"
        danger
        onConfirm={confirmCatDelete}
        onCancel={() => setCatDelete(null)}
      />
    </>
  );
}
