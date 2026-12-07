import React, { useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Reveal from '../components/Reveal';
import './landing.css';

const FEATURES = [
  {
    icon: '✎',
    title: 'AI Marketing Studio',
    text: 'Turn a product name into descriptions, Instagram captions, WhatsApp messages, hashtags and ad headlines — in your language and tone.',
  },
  {
    icon: '◪',
    title: 'Smart Campaign Planner',
    text: 'Get a full campaign plan: strategy, offers, posting schedule and budget split, then track real performance against it.',
  },
  {
    icon: '◈',
    title: 'Combo & Bundle Engine',
    text: 'Family packs, festival boxes and buy-2-get-1 offers priced from your actual costs — with loss protection built in.',
  },
  {
    icon: '☺',
    title: 'Customer Intelligence',
    text: 'Automatic segmentation into new, repeat, high-value and at-risk customers, with a marketing idea for each group.',
  },
  {
    icon: '✦',
    title: 'Loyalty & Referrals',
    text: 'Points, tiers and referral codes with duplicate-claim and self-referral protection already handled.',
  },
  {
    icon: '◔',
    title: 'Real Sales Analytics',
    text: 'Revenue, repeat rate, best sellers and low stock — computed from your actual orders with Pandas, never faked.',
  },
];

const STEPS = [
  { n: '1', t: 'Register your business', d: 'Name, category, location and language — two minutes, no card.' },
  { n: '2', t: 'Add your products', d: 'Price, cost and stock. Profit margin is calculated for you.' },
  { n: '3', t: 'Let the AI do the selling', d: 'Generate copy, plan campaigns and price new products.' },
  { n: '4', t: 'Grow with real data', d: 'See what sells, who comes back, and what to do next.' },
];

const STATS = [
  { v: '15', l: 'growth modules' },
  { v: '20', l: 'database tables' },
  { v: '100%', l: 'real data, no fake dashboards' },
  { v: '1', l: 'simple dashboard' },
];

export default function LandingPage() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const heroRef = useRef(null);

  // Subtle pointer parallax on the hero mock-up. Skipped entirely when the
  // visitor has asked for reduced motion.
  const handleHeroMove = (e) => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const el = heroRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    el.style.setProperty('--mmx', x.toFixed(3));
    el.style.setProperty('--mmy', y.toFixed(3));
  };

  const resetHero = () => {
    const el = heroRef.current;
    if (!el) return;
    el.style.setProperty('--mmx', '0');
    el.style.setProperty('--mmy', '0');
  };

  return (
    <div className="landing">
      <header className="landing__nav">
        <Link to="/" className="landing__brand">
          <span className="landing__logo">M</span>
          MarketMate AI
        </Link>
        <nav className="landing__links">
          <a href="#features">Features</a>
          <a href="#how">How it works</a>
          <a href="#modules">Modules</a>
        </nav>
        <div className="landing__actions">
          <Link to="/login" className="btn btn--ghost">Sign in</Link>
          <Link to="/register" className="btn btn--primary">Start free</Link>
        </div>
      </header>

      <section
        className="hero"
        ref={heroRef}
        onMouseMove={handleHeroMove}
        onMouseLeave={resetHero}
      >
        <div className="hero__inner">
          <div className="hero__copy">
            <span className="hero__eyebrow">For homemade & local product businesses</span>
            <h1>
              Turn your homemade brand into a{' '}
              <em>competitive digital business</em>
            </h1>
            <p className="hero__lede">
              MarketMate AI brings marketing, sales, customer intelligence and growth
              recommendations into one dashboard — built for pickles, spices, sweets,
              crafts and every homemade product in between.
            </p>
            <div className="hero__cta">
              <Link to="/register" className="btn btn--primary btn--lg">
                Create your free account
              </Link>
              <a href="#how" className="btn btn--secondary btn--lg">
                See how it works
              </a>
            </div>
            <ul className="hero__points">
              <li>✓ AI content in your business language</li>
              <li>✓ Real analytics from your own orders</li>
              <li>✓ No card required to start</li>
            </ul>
          </div>

          <div className="hero__visual" aria-hidden="true">
            <div className="mock mock--main">
              <div className="mock__bar">
                <span /><span /><span />
              </div>
              <div className="mock__body">
                <div className="mock__stat">
                  <small>Revenue</small>
                  <strong>₹1,24,500</strong>
                  <span className="mock__up">▲ 18%</span>
                </div>
                <div className="mock__chart">
                  {[38, 52, 45, 68, 61, 84, 76].map((h, i) => (
                    <span key={i} style={{ height: `${h}%` }} />
                  ))}
                </div>
                <div className="mock__rows">
                  <div className="mock__row"><span className="mock__pill" /> Avakaya Pickle <b>42 sold</b></div>
                  <div className="mock__row"><span className="mock__pill mock__pill--b" /> Boondi Ladoo <b>31 sold</b></div>
                  <div className="mock__row"><span className="mock__pill mock__pill--c" /> Sambar Powder <b>27 sold</b></div>
                </div>
              </div>
            </div>

            <div className="mock mock--float mock--ai mm-float">
              <strong>✦ AI suggestion</strong>
              <p>Bundle Avakaya + Sambar Powder at ₹449 — customers buy both together.</p>
            </div>

            <div className="mock mock--float mock--order mm-float-alt">
              <span className="mock__check">✓</span>
              <div>
                <strong>New order</strong>
                <small>₹1,047 · Delivered</small>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="stats-strip">
        <div className="stats-strip__inner">
          {STATS.map((s) => (
            <div key={s.l} className="stats-strip__item">
              <strong>{s.v}</strong>
              <span>{s.l}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="section" id="features">
        <Reveal className="section__head">
          <span className="section__eyebrow">Everything in one place</span>
          <h2>Built the way a small business actually works</h2>
          <p>
            Not a generic store builder — every module is designed around handmade
            products, thin margins and the reality of running things solo.
          </p>
        </Reveal>
        <div className="feature-grid mm-stagger">
          {FEATURES.map((f) => (
            <article key={f.title} className="feature">
              <span className="feature__icon">{f.icon}</span>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="section section--alt" id="how">
        <Reveal className="section__head">
          <span className="section__eyebrow">Getting started</span>
          <h2>Live in four steps</h2>
        </Reveal>
        <div className="steps mm-stagger">
          {STEPS.map((s) => (
            <div key={s.n} className="step">
              <span className="step__n">{s.n}</span>
              <h3>{s.t}</h3>
              <p>{s.d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="section" id="modules">
        <Reveal className="section__head">
          <span className="section__eyebrow">The full platform</span>
          <h2>Fifteen modules that work together</h2>
        </Reveal>
        <Reveal className="module-cloud" delay={80}>
          {[
            'Business registration & profile', 'Product management', 'AI selling assistant',
            'Poster & ad studio', 'Campaign planner', 'Combo generator', 'Customer segmentation',
            'Loyalty & referrals', 'Order management', 'WhatsApp & social sharing',
            'Review analyzer', 'Sales & demand analytics', 'Pricing assistant',
            'Festival marketing calendar', 'Competitor intelligence',
          ].map((m) => (
            <span key={m} className="module-chip">{m}</span>
          ))}
        </Reveal>
      </section>

      <section className="cta-band">
        <div className="cta-band__inner">
          <h2>Your products are already good. Make them easier to find.</h2>
          <p>Set up your business, add your first product and generate your first ad copy today.</p>
          <div className="cta-band__actions">
            <Link to="/register" className="btn btn--primary btn--lg">Get started free</Link>
            <button
              type="button"
              className="btn btn--secondary btn--lg"
              onClick={() => navigate(isAuthenticated ? '/app/dashboard' : '/login')}
            >
              {isAuthenticated ? 'Go to dashboard' : 'Sign in'}
            </button>
          </div>
        </div>
      </section>

      <footer className="landing__footer">
        <div className="landing__footer-inner">
          <div>
            <div className="landing__brand" style={{ marginBottom: '0.6rem' }}>
              <span className="landing__logo">M</span> MarketMate AI
            </div>
            <p className="muted small" style={{ maxWidth: 340 }}>
              AI-powered marketing, sales and business growth for homemade product
              businesses.
            </p>
          </div>
          <div className="landing__footer-cols">
            <div>
              <strong>Product</strong>
              <a href="#features">Features</a>
              <a href="#modules">Modules</a>
              <a href="#how">How it works</a>
            </div>
            <div>
              <strong>Get started</strong>
              <Link to="/register">Create account</Link>
              <Link to="/login">Sign in</Link>
            </div>
          </div>
        </div>
        <div className="landing__legal">
          <span>© {new Date().getFullYear()} MarketMate AI</span>
          <span className="tiny">
            AI suggestions are estimates, not guaranteed results. Sales figures shown
            come only from your own recorded orders.
          </span>
        </div>
      </footer>
    </div>
  );
}
