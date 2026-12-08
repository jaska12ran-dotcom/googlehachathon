import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api from '../services/api';
import EmptyState from '../components/EmptyState';
import Modal from '../components/Modal';
import { MarketMateLogo, WhatsAppLogo, InstagramLogo, FacebookLogo } from '../components/AppLogos';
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
  const [q, setQ] = useState('');
  const [cart, setCart] = useState(loadCart);
  const [detail, setDetail] = useState(null);
  const [cartOpen, setCartOpen] = useState(false);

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

  const filtered = useMemo(() => {
    return products.filter((p) => {
      if (cat && p.category_id !== cat) return false;
      if (q) {
        const n = q.toLowerCase();
        const hay = `${p.name} ${p.description || ''} ${p.short_description || ''}`.toLowerCase();
        if (!hay.includes(n)) return false;
      }
      return true;
    });
  }, [products, cat, q]);

  const cartCount = cart.reduce((n, i) => n + i.quantity, 0);
  const cartTotal = cart.reduce((n, i) => n + i.price * i.quantity, 0);

  const addToCart = (p) => {
    setCart((prev) => {
      const found = prev.find((i) => i.id === p.id);
      const next = found
        ? prev.map((i) => (i.id === p.id ? { ...i, quantity: i.quantity + 1 } : i))
        : [...prev, { id: p.id, name: p.name, price: Number(p.price), quantity: 1, image_url: p.image_url }];
      saveCart(next);
      return next;
    });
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
            {store.logo_url ? <img src={store.logo_url} alt="" /> : <MarketMateLogo size={40} />}
          </span>
          <span>
            <strong>{store.name}</strong>
            <small>{store.location}</small>
          </span>
        </Link>

        <div className="store__search">
          <input
            className="input"
            placeholder="Search products…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search products"
          />
        </div>

        <button type="button" className="btn btn--primary store__cart-btn" onClick={() => setCartOpen(true)}>
          🛒 Cart{cartCount > 0 && <span className="store__cart-count">{cartCount}</span>}
        </button>
      </header>

      <section className="store__hero">
        <div>
          <span className="store__eyebrow">{store.category || 'Homemade products'}</span>
          <h1>{store.name}</h1>
          <p>{store.description}</p>
          <div className="store__hero-links">
            {store.social_whatsapp && (
              <a href={store.social_whatsapp} target="_blank" rel="noreferrer" className="btn btn--secondary btn--sm">
                <WhatsAppLogo size={16} /> WhatsApp
              </a>
            )}
            {store.social_instagram && (
              <a href={store.social_instagram} target="_blank" rel="noreferrer" className="btn btn--secondary btn--sm">
                <InstagramLogo size={16} /> Instagram
              </a>
            )}
            {store.social_facebook && (
              <a href={store.social_facebook} target="_blank" rel="noreferrer" className="btn btn--secondary btn--sm">
                <FacebookLogo size={16} /> Facebook
              </a>
            )}
          </div>
        </div>
      </section>

      <div className="store__filters">
        <button
          type="button"
          className={`store__chip${cat === '' ? ' on' : ''}`}
          onClick={() => setCat('')}
        >
          All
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

        {filtered.map((p) => (
          <article key={p.id} className="product-card">
            <button
              type="button"
              className="product-card__media"
              onClick={() => setDetail(p)}
              aria-label={`View ${p.name}`}
            >
              {p.image_url ? (
                <img src={p.image_url} alt={p.name} loading="lazy" />
              ) : (
                <span className="product-card__placeholder">{(p.name || 'P')[0]}</span>
              )}
              {Number(p.stock) === 0 && <span className="product-card__soldout">Sold out</span>}
            </button>

            <div className="product-card__body">
              {p.category_name && <span className="product-card__cat">{p.category_name}</span>}
              <h3>{p.name}</h3>
              {p.short_description && <p className="product-card__desc">{p.short_description}</p>}
              <div className="product-card__foot">
                <div>
                  <strong className="product-card__price">{inr(p.price)}</strong>
                  {p.weight && <small className="product-card__weight">{p.weight}</small>}
                </div>
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  disabled={Number(p.stock) === 0}
                  onClick={() => addToCart(p)}
                >
                  {Number(p.stock) === 0 ? 'Sold out' : 'Add'}
                </button>
              </div>
            </div>
          </article>
        ))}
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
      <Modal open={Boolean(detail)} title={detail?.name || ''} onClose={() => setDetail(null)}
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setDetail(null)}>Close</button>
            <button
              type="button"
              className="btn btn--primary"
              disabled={!detail || Number(detail.stock) === 0}
              onClick={() => {
                addToCart(detail);
                setDetail(null);
                setCartOpen(true);
              }}
            >
              {detail && Number(detail.stock) === 0 ? 'Sold out' : 'Add to cart'}
            </button>
          </>
        }
      >
        {detail && (
          <div className="product-detail">
            <div className="product-detail__media">
              {detail.image_url ? (
                <img src={detail.image_url} alt={detail.name} />
              ) : (
                <span className="product-card__placeholder">{detail.name[0]}</span>
              )}
            </div>
            <div>
              <div className="flex-between">
                <strong className="product-detail__price">{inr(detail.price)}</strong>
                <span className={`badge ${Number(detail.stock) > 0 ? 'badge--green' : 'badge--red'}`}>
                  {Number(detail.stock) > 0 ? `${detail.stock} in stock` : 'Out of stock'}
                </span>
              </div>
              <p className="small">{detail.description || detail.short_description}</p>
              {detail.weight && <p className="small muted">Pack size: {detail.weight}</p>}
              {detail.ingredients && (
                <div className="product-detail__block">
                  <strong className="small">Ingredients</strong>
                  <p className="small muted" style={{ margin: 0 }}>{detail.ingredients}</p>
                </div>
              )}
              {Array.isArray(detail.tags) && detail.tags.length > 0 && (
                <div className="flex gap-1 wrap mt-1">
                  {detail.tags.map((t) => <span key={t} className="badge">#{t}</span>)}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Cart */}
      <Modal
        open={cartOpen}
        title={`Your cart (${cartCount})`}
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
          <EmptyState icon="🛒" title="Your cart is empty" message="Add a few products to get started." />
        ) : (
          <div className="cart-list">
            {cart.map((i) => (
              <div key={i.id} className="cart-row">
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
