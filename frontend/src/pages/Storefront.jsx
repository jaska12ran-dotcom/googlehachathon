import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api from '../services/api';
import EmptyState from '../components/EmptyState';
import Modal from '../components/Modal';
import HomemadeProductVisual, {
  attachCardLightEffect,
  resetCardLightEffect,
} from '../components/HomemadeProductVisual';
import { MarketMateLogo, WhatsAppLogo, InstagramLogo, FacebookLogo } from '../components/AppLogos';
import { safeExternalUrl, safeImageSrc } from '../utils/safeUrl';
import './storefront.css';

const inr = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const CART_KEY = 'marketmate.cart';

export function loadCart() {
  try {
    return JSON.parse(localStorage.getItem(CART_KEY)) || [];
  } catch {
    return [];
  }
}

export function saveCart(items) {
  localStorage.setItem(CART_KEY, JSON.stringify(items));
}

export default function Storefront() {
  const { businessId } = useParams();
  const navigate = useNavigate();

  const [store, setStore] = useState(null);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cat, setCat] = useState('');
  const [sortBy, setSortBy] = useState('featured');
  const [q, setQ] = useState('');
  const [cart, setCart] = useState(loadCart);
  const [detail, setDetail] = useState(null);
  const [detailQty, setDetailQty] = useState(1);
  const [cartOpen, setCartOpen] = useState(false);
  const [addedId, setAddedId] = useState(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const [b, p, c] = await Promise.all([
          api.get(`/storefront/business/${businessId}`),
          api.get(`/storefront/products`, { business_id: businessId, per_page: 60 }),
          api.get(`/storefront/business/${businessId}/categories`),
        ]);
        if (!alive) return;
        setStore(b);
        setProducts(Array.isArray(p) ? p : []);
        setCategories(Array.isArray(c) ? c : []);
      } catch (err) {
        if (alive) setError(err.message);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [businessId]);

  const catMap = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.id, c.name])),
    [categories]
  );

  const featuredProduct = useMemo(
    () => products.find((p) => p.image_url && Number(p.stock) > 0) || products[0] || null,
    [products]
  );

  const filtered = useMemo(() => {
    const list = products.filter((p) => {
      if (cat && p.category_id !== cat) return false;
      if (q) {
        const n = q.toLowerCase();
        const hay = `${p.name} ${p.description || ''} ${p.short_description || ''} ${p.ingredients || ''}`.toLowerCase();
        if (!hay.includes(n)) return false;
      }
      return true;
    });
    if (sortBy === 'price_asc') {
      return [...list].sort((a, b) => Number(a.price) - Number(b.price));
    }
    if (sortBy === 'price_desc') {
      return [...list].sort((a, b) => Number(b.price) - Number(a.price));
    }
    return list;
  }, [products, cat, q, sortBy]);

  const cartCount = cart.reduce((n, i) => n + i.quantity, 0);
  const cartTotal = cart.reduce((n, i) => n + i.price * i.quantity, 0);

  const addToCart = (p, count = 1) => {
    setCart((prev) => {
      const found = prev.find((i) => i.id === p.id);
      const next = found
        ? prev.map((i) => (i.id === p.id ? { ...i, quantity: i.quantity + count } : i))
        : [...prev, { id: p.id, name: p.name, price: Number(p.price), quantity: count, image_url: p.image_url, category_name: p.category_name || catMap[p.category_id] }];
      saveCart(next);
      return next;
    });
    setAddedId(p.id);
    window.setTimeout(() => {
      setAddedId((cur) => (cur === p.id ? null : cur));
    }, 1200);
  };

  const openDetail = (p) => {
    setDetail(p);
    setDetailQty(1);
  };

  const setQty = (id, qty) => {
    setCart((prev) => {
      const next = prev
        .map((i) => (i.id === id ? { ...i, quantity: Math.max(0, qty) } : i))
        .filter((i) => i.quantity > 0);
      saveCart(next);
      return next;
    });
  };

  if (loading) {
    return (
      <div className="store">
        <div className="loading-screen">
          <div className="spinner" aria-hidden="true" />
          <p>Loading store…</p>
        </div>
      </div>
    );
  }

  if (error || !store) {
    return (
      <div className="store">
        <div className="store__empty">
          <EmptyState
            icon="◎"
            title="Store not available"
            message={error || 'This store does not exist or is not published yet.'}
            action={
              <Link to="/" className="btn btn--primary">Back to MarketMate AI</Link>
            }
          />
        </div>
      </div>
    );
  }

  return (
    <div className="store">
      <header className="store__nav">
        <Link to="/" className="store__brand">
          <span className="store__logo">
            {safeImageSrc(store.logo_url) ? (
              <img src={safeImageSrc(store.logo_url)} alt="" />
            ) : (
              <MarketMateLogo size={40} />
            )}
          </span>
          <span>
            <strong>{store.name}</strong>
            <small>{store.location}</small>
          </span>
        </Link>

        <div className="store__search">
          <input
            className="input"
            placeholder="Search pickles, spices, snacks, ingredients…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search products"
          />
        </div>

        <button type="button" className="btn btn--primary store__cart-btn" onClick={() => setCartOpen(true)}>
          Bag{cartCount > 0 ? ` (${cartCount})` : ''}
          {cartCount > 0 && <span className="store__cart-count">{cartCount}</span>}
        </button>
      </header>

      <section className="store__hero">
        <div className="store__hero-inner">
          <div className="store__hero-copy">
            <span className="store__eyebrow">{store.category || 'Small-batch homemade pantry'}</span>
            <h1>{store.name}</h1>
            <p>{store.description}</p>
            <div className="store__hero-links">
              {safeExternalUrl(store.social_whatsapp) && (
                <a href={safeExternalUrl(store.social_whatsapp)} target="_blank" rel="noopener noreferrer" className="btn btn--secondary btn--sm">
                  <WhatsAppLogo size={16} /> WhatsApp
                </a>
              )}
              {safeExternalUrl(store.social_instagram) && (
                <a href={safeExternalUrl(store.social_instagram)} target="_blank" rel="noopener noreferrer" className="btn btn--secondary btn--sm">
                  <InstagramLogo size={16} /> Instagram
                </a>
              )}
              {safeExternalUrl(store.social_facebook) && (
                <a href={safeExternalUrl(store.social_facebook)} target="_blank" rel="noopener noreferrer" className="btn btn--secondary btn--sm">
                  <FacebookLogo size={16} /> Facebook
                </a>
              )}
            </div>
          </div>

          {featuredProduct && (
            <div
              className="store__hero-showcase"
              role="button"
              tabIndex={0}
              onClick={() => openDetail(featuredProduct)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') openDetail(featuredProduct);
              }}
            >
              <HomemadeProductVisual
                src={featuredProduct.image_url}
                name={featuredProduct.name}
                categoryName={featuredProduct.category_name || catMap[featuredProduct.category_id]}
                tags={featuredProduct.tags}
                loading="eager"
              />
              <div className="store__hero-caption">
                <div>
                  <small>Kitchen signature · {featuredProduct.weight || 'Fresh batch'}</small>
                  <strong>{featuredProduct.name}</strong>
                </div>
                <strong>{inr(featuredProduct.price)}</strong>
              </div>
            </div>
          )}
        </div>
      </section>

      <div className="store__controls">
        <div className="store__filters" role="tablist" aria-label="Filter products by category">
          <button
            type="button"
            className={`store__chip${cat === '' ? ' on' : ''}`}
            onClick={() => setCat('')}
          >
            All ({products.length})
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`store__chip${cat === c.id ? ' on' : ''}`}
              onClick={() => setCat(c.id)}
            >
              {c.name}
            </button>
          ))}
        </div>

        <select
          className="select store__sort"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          aria-label="Sort products"
        >
          <option value="featured">Sort: Featured</option>
          <option value="price_asc">Price: Low to High</option>
          <option value="price_desc">Price: High to Low</option>
        </select>
      </div>

      <main className="store__grid">
        {filtered.length === 0 && (
          <div style={{ gridColumn: '1 / -1' }}>
            <EmptyState
              icon="⌕"
              title="No products found"
              message={q ? `Nothing matches “${q}”.` : 'This store has no published products yet.'}
            />
          </div>
        )}

        {filtered.map((p) => {
          const categoryLabel = p.category_name || catMap[p.category_id];
          const stockNum = Number(p.stock);
          const isLow = stockNum > 0 && stockNum <= Number(p.low_stock_threshold || 5);
          const isAdded = addedId === p.id;
          return (
            <article
              key={p.id}
              className="product-card tilt-card"
              onPointerMove={attachCardLightEffect}
              onPointerLeave={resetCardLightEffect}
            >
              <button
                type="button"
                className="product-card__media"
                onClick={() => openDetail(p)}
                aria-label={`Inspect ${p.name}`}
              >
                <HomemadeProductVisual
                  src={p.image_url}
                  name={p.name}
                  categoryName={categoryLabel}
                  tags={p.tags}
                />
                {stockNum === 0 && <span className="product-card__soldout">Sold out</span>}
                <span className="product-card__quickview">Inspect recipe</span>
              </button>

              <div className="product-card__body">
                <div className="product-card__meta">
                  {categoryLabel && <span className="product-card__cat">{categoryLabel}</span>}
                  {categoryLabel && p.weight && <span aria-hidden="true">·</span>}
                  {p.weight && <span>{p.weight}</span>}
                </div>
                <h3>{p.name}</h3>
                {p.short_description && <p className="product-card__desc">{p.short_description}</p>}
                <div className="product-card__foot">
                  <div>
                    <strong className="product-card__price">{inr(p.price)}</strong>
                    <span className={`product-card__stock${isLow ? ' is-low' : ''}`}>
                      {stockNum === 0
                        ? 'Out of stock'
                        : isLow
                          ? `Only ${stockNum} left`
                          : 'Small-batch fresh'}
                    </span>
                  </div>
                  <button
                    type="button"
                    className={`btn btn--sm ${isAdded ? 'btn--secondary' : 'btn--primary'}`}
                    disabled={stockNum === 0}
                    onClick={() => addToCart(p, 1)}
                  >
                    {stockNum === 0 ? 'Sold out' : isAdded ? 'Added ✓' : 'Add to bag'}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </main>

      <footer className="store__footer">
        <div>
          <strong>{store.name}</strong>
          <p className="tiny muted">{store.location} {store.contact_number ? `· ${store.contact_number}` : ''}</p>
        </div>
        <p className="tiny muted" style={{ maxWidth: 520 }}>
          Powered by MarketMate AI. Product availability and pricing are set by the store owner.
        </p>
      </footer>

      {/* Product detail */}
      <Modal
        open={Boolean(detail)}
        title={detail?.name || ''}
        onClose={() => setDetail(null)}
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setDetail(null)}>Close</button>
            <button
              type="button"
              className="btn btn--primary"
              disabled={!detail || Number(detail.stock) === 0}
              onClick={() => {
                addToCart(detail, detailQty);
                setDetail(null);
                setCartOpen(true);
              }}
            >
              {detail && Number(detail.stock) === 0 ? 'Sold out' : `Add ${detailQty} · ${inr(Number(detail?.price || 0) * detailQty)}`}
            </button>
          </>
        }
      >
        {detail && (
          <div className="product-detail">
            <div className="product-detail__media">
              <HomemadeProductVisual
                src={detail.image_url}
                name={detail.name}
                categoryName={detail.category_name || catMap[detail.category_id]}
                tags={detail.tags}
              />
            </div>
            <div>
              <div className="flex-between mb-1">
                <strong className="product-detail__price">{inr(detail.price)}</strong>
                <span className="small muted">
                  {Number(detail.stock) > 0 ? `${detail.stock} jars/packs ready` : 'Out of stock'}
                </span>
              </div>
              <p className="small">{detail.description || detail.short_description}</p>
              {detail.weight && (
                <p className="tiny muted">
                  Pack size: {detail.weight}
                </p>
              )}
              {detail.ingredients && (
                <div className="product-detail__block">
                  <strong className="small">Pure ingredients</strong>
                  <p className="small muted" style={{ margin: '0.2rem 0 0' }}>{detail.ingredients}</p>
                </div>
              )}
              {detail.additional_info && (
                <div className="product-detail__block">
                  <strong className="small">Storage & shelf life</strong>
                  <p className="small muted" style={{ margin: '0.2rem 0 0' }}>{detail.additional_info}</p>
                </div>
              )}
              {Number(detail.stock) > 0 && (
                <div className="flex-center gap-2 mt-2">
                  <span className="small muted">Quantity</span>
                  <div className="qty">
                    <button
                      type="button"
                      onClick={() => setDetailQty((n) => Math.max(1, n - 1))}
                      aria-label="Decrease quantity"
                    >
                      −
                    </button>
                    <span>{detailQty}</span>
                    <button
                      type="button"
                      onClick={() => setDetailQty((n) => Math.min(Number(detail.stock) || 10, n + 1))}
                      aria-label="Increase quantity"
                    >
                      +
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Cart */}
      <Modal
        open={cartOpen}
        title={`Your bag (${cartCount})`}
        onClose={() => setCartOpen(false)}
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setCartOpen(false)}>Continue shopping</button>
            <button
              type="button"
              className="btn btn--primary"
              disabled={cart.length === 0}
              onClick={() => {
                setCartOpen(false);
                navigate('/checkout', { state: { businessId } });
              }}
            >
              Checkout · {inr(cartTotal)}
            </button>
          </>
        }
      >
        {cart.length === 0 ? (
          <EmptyState icon="🛍️" title="Your bag is empty" message="Add a few homemade items to get started." />
        ) : (
          <div className="cart-list">
            {cart.map((i) => (
              <div key={i.id} className="cart-row">
                <div className="cart-row__thumb">
                  <HomemadeProductVisual
                    src={i.image_url}
                    name={i.name}
                    categoryName={i.category_name}
                    compact
                    style={{ width: 48, height: 48 }}
                  />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <strong className="small">{i.name}</strong>
                  <div className="tiny muted">{inr(i.price)} each</div>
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
            <hr className="divider" />
            <div className="flex-between">
              <strong>Total</strong>
              <strong className="mono">{inr(cartTotal)}</strong>
            </div>
            <p className="tiny muted mb-0">
              Delivery ₹40 on orders under ₹500 — free above that.
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}
