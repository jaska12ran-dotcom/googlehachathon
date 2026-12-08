import React, { useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Reveal from '../components/Reveal';
import Modal from '../components/Modal';
import HomemadeProductVisual, {
  attachCardLightEffect,
  resetCardLightEffect,
} from '../components/HomemadeProductVisual';
import { loadCart, saveCart } from './Storefront';
import {
  MarketMateLogo,
  WhatsAppLogo,
  InstagramLogo,
  FacebookLogo,
  GeminiLogo,
  RazorpayLogo,
  UpiLogo,
  GoogleMapsLogo,
  SupabaseLogo,
  NavIcon,
} from '../components/AppLogos';
import './landing.css';

const DEMO_STORE_ID = '11111111-1111-1111-1111-111111111111';
const inr = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });

const HERO_PRODUCTS = [
  {
    id: 'avakaya',
    name: 'Avakaya Mango Pickle',
    sold: '42 jars sold',
    revenue: '₹12,558',
    image: '/src/assets/images/product_avakaya_pickle_1796721497721.jpg',
    bars: [38, 52, 45, 68, 61, 84, 92],
    whatsapp:
      'Fresh batch of Andhra Avakaya Mango Pickle (400g) just packed! Sun-cured, cold-pressed gingelly oil. Order direct on our store link — ₹299.',
    instagram:
      'Homemade Andhra Avakaya, bottled fresh in small batches. Zero preservatives, pure heirloom spices. Tap link in bio to order.',
    bundle: 'Bundle Avakaya + Sambar Powder at ₹449 — customers buy both together.',
  },
  {
    id: 'ladoo',
    name: 'Boondi Ladoo Box',
    sold: '31 boxes sold',
    revenue: '₹12,369',
    image: '/src/assets/images/product_boondi_ladoo_1796721500755.jpg',
    bars: [28, 42, 58, 50, 74, 80, 88],
    whatsapp:
      'Festive Boondi Ladoo made in pure cow ghee — 500g gift box ready for dispatch today! Reply YES to reserve yours.',
    instagram:
      'Golden, melt-in-the-mouth Boondi Ladoo crafted with cardamom & cashews. Pre-book family gift packs for the weekend.',
    bundle: 'Pair Boondi Ladoo + Mysore Pak at ₹799 for festive family gifting.',
  },
  {
    id: 'sambar',
    name: 'Sambar Powder 250g',
    sold: '27 packs sold',
    revenue: '₹5,373',
    image: '/src/assets/images/product_sambar_powder_1796721498560.jpg',
    bars: [34, 40, 48, 55, 66, 72, 79],
    whatsapp:
      'Roasted aroma you can smell across the kitchen — our stone-ground Sambar Powder is restocked. Grab 2 packs for ₹369.',
    instagram:
      'Slow-roasted coriander, red chillies & curry leaves ground fresh every Tuesday. Small-batch spice tins now back in stock.',
    bundle: 'Add Sambar Powder + Gunpowder Podi combo for ₹349 with free local delivery.',
  },
];

const SHOWCASE_PRODUCTS = [
  {
    id: '33333333-3333-3333-3333-333333333301',
    name: 'Avakaya Mango Pickle',
    category: 'Pickles',
    weight: '400 g',
    price: 299,
    unitCost: 207,
    craftNote: '7-day sun-cured · Cold-pressed sesame oil',
    short_description: 'Raw mango pickle with stone-ground mustard and Guntur red chilli.',
    ingredients: 'Raw mango, mustard powder, red chilli powder, sesame oil, salt, fenugreek',
    shelfLife: 'Store in a cool dry place. Use a dry spoon. Best within 6 months.',
    image_url: '/src/assets/images/product_avakaya_pickle_1796721497721.jpg',
    tags: ['veg', 'pickle', 'andhra'],
  },
  {
    id: '33333333-3333-3333-3333-333333333302',
    name: 'Gongura Pickle',
    category: 'Pickles',
    weight: '350 g',
    price: 279,
    unitCost: 192,
    craftNote: 'Hand-picked sorrel leaves · Slow-simmered',
    short_description: 'Tangy Andhra sorrel leaf pickle tempered with whole garlic and sesame oil.',
    ingredients: 'Gongura leaves, sesame oil, mustard, red chilli, garlic, salt',
    shelfLife: 'Refrigerate after opening. Best within 3 months.',
    image_url: '/src/assets/images/product_gongura_pickle_1796721498244.jpg',
    tags: ['veg', 'pickle', 'andhra'],
  },
  {
    id: '33333333-3333-3333-3333-333333333303',
    name: 'Homemade Sambar Powder',
    category: 'Spice Powders',
    weight: '250 g',
    price: 199,
    unitCost: 135,
    craftNote: 'Dry-roasted weekly · Stone-ground',
    short_description: 'Aromatic coriander, pepper, lentil and curry leaf blend ground in small batches.',
    ingredients: 'Coriander seeds, dried chillies, black pepper, cumin, fenugreek, tur dal, chana dal, curry leaves',
    shelfLife: 'Keep in an airtight jar away from sunlight. Best within 4 months.',
    image_url: '/src/assets/images/product_sambar_powder_1796721498560.jpg',
    tags: ['veg', 'spice', 'powder'],
  },
  {
    id: '33333333-3333-3333-3333-333333333304',
    name: 'Gunpowder Podi (Milagai Podi)',
    category: 'Spice Powders',
    weight: '200 g',
    price: 179,
    unitCost: 123,
    craftNote: 'Coarse lentil roast · Zero fillers',
    short_description: 'Crunchy roasted urad dal, sesame and chilli podi for hot idli, dosa and steamed rice.',
    ingredients: 'Urad dal, chana dal, dried red chillies, sesame oil, asafoetida, salt',
    shelfLife: 'Pair with gingelly oil or warm ghee. Best within 4 months.',
    image_url: '/src/assets/images/product_gunpowder_podi_1796721498632.jpg',
    tags: ['veg', 'spice', 'podi'],
  },
  {
    id: '33333333-3333-3333-3333-333333333305',
    name: 'Murukku (Chakli)',
    category: 'Snacks',
    weight: '250 g',
    price: 149,
    unitCost: 108,
    craftNote: 'Hand-pressed spirals · Fresh rice batter',
    short_description: 'Crisp sesame and cumin rice-lentil spirals packed in moisture-sealed kraft pouches.',
    ingredients: 'Rice flour, urad dal flour, sesame seeds, butter, chilli powder, asafoetida, salt',
    shelfLife: 'Store in an airtight tin. Stays crunchy for 15 days.',
    image_url: '/src/assets/images/product_murukku_chakli_1796721499225.jpg',
    tags: ['veg', 'snack', 'crunchy'],
  },
  {
    id: '33333333-3333-3333-3333-333333333306',
    name: 'Boondi Ladoo',
    category: 'Sweets',
    weight: '500 g (12 pcs)',
    price: 399,
    unitCost: 290,
    craftNote: 'Pure cow ghee · Saffron & pistachios',
    short_description: 'Festive gram-flour pearls steeped in cardamom syrup and hand-rolled into gift boxes.',
    ingredients: 'Gram flour, sugar, pure ghee, cardamom, saffron, pistachios',
    shelfLife: 'Best enjoyed fresh within 10 days.',
    image_url: '/src/assets/images/product_boondi_ladoo_1796721500755.jpg',
    tags: ['veg', 'sweet', 'festive'],
  },
];

const SHOWCASE_CATS = ['All', 'Pickles', 'Spice Powders', 'Snacks', 'Sweets'];

const CHANNELS = [
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    Logo: WhatsAppLogo,
    role: 'Click-to-chat promos & order updates',
    detail:
      'Generate ready-to-send broadcast messages, follow-ups, and festival greetings, then launch WhatsApp pre-filled with your storefront link in one click.',
    route: '/app/marketing',
  },
  {
    id: 'instagram',
    name: 'Instagram',
    Logo: InstagramLogo,
    role: 'Captions, hashtags & 1080×1080 posters',
    detail:
      'Turn any homemade product into scroll-stopping square posts and story concepts with your real product photo baked into downloadable PNG posters.',
    route: '/app/marketing',
  },
  {
    id: 'facebook',
    name: 'Facebook',
    Logo: FacebookLogo,
    role: 'Local community posts & ad creatives',
    detail:
      'Draft neighborhood-friendly posts and 1200×630 banner layouts tailored to local buyers, plus structured campaign budgets and weekly schedules.',
    route: '/app/campaigns',
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    Logo: GeminiLogo,
    role: 'Safe, multilingual content engine',
    detail:
      'Writes copy in 10 Indian languages with built-in claim screening so unverified health or certification claims never slip into your ads.',
    route: '/app/marketing',
  },
  {
    id: 'razorpay',
    name: 'Razorpay',
    Logo: RazorpayLogo,
    role: 'Instant payment links on orders',
    detail:
      'Create trackable online payment links right from your order ledger alongside Cash on Delivery and bank transfer support.',
    route: '/app/orders',
  },
  {
    id: 'upi',
    name: 'UPI',
    Logo: UpiLogo,
    role: 'Zero-friction Indian checkout',
    detail:
      'Customers browsing your public storefront can check out in seconds using UPI, Cash on Delivery, loyalty points, or referral codes.',
    route: `/store/${DEMO_STORE_ID}`,
  },
  {
    id: 'maps',
    name: 'Google Maps',
    Logo: GoogleMapsLogo,
    role: 'Neighborhood & city discovery',
    detail:
      'Tag your city, delivery radius, and regional festival calendar so promotions match local buyer demand across India.',
    route: '/app/festivals',
  },
  {
    id: 'supabase',
    name: 'Cloud Store',
    Logo: SupabaseLogo,
    role: 'Structured orders, CRM & loyalty',
    detail:
      'Every product margin, stock alert, customer segment, review, and loyalty transaction stays organized in one reliable workspace.',
    route: '/app/dashboard',
  },
];

const FEATURES = [
  {
    icon: 'marketing',
    title: 'AI Marketing Studio',
    text: 'Turn a product name into descriptions, Instagram captions, WhatsApp messages, hashtags and ad headlines — in your language and tone.',
    logos: [WhatsAppLogo, InstagramLogo, FacebookLogo, GeminiLogo],
  },
  {
    icon: 'campaigns',
    title: 'Smart Campaign Planner',
    text: 'Get a full campaign plan: strategy, offers, posting schedule and budget split, then track real performance against it.',
    logos: [InstagramLogo, FacebookLogo, WhatsAppLogo],
  },
  {
    icon: 'bundles',
    title: 'Combo & Bundle Engine',
    text: 'Family packs, festival boxes and buy-2-get-1 offers priced from your actual costs — with loss protection built in.',
    logos: [MarketMateLogo],
  },
  {
    icon: 'customers',
    title: 'Customer Intelligence',
    text: 'Automatic segmentation into new, repeat, high-value and at-risk customers, with a marketing idea for each group.',
    logos: [WhatsAppLogo, SupabaseLogo],
  },
  {
    icon: 'loyalty',
    title: 'Loyalty & Referrals',
    text: 'Points, tiers and referral codes with duplicate-claim and self-referral protection already handled.',
    logos: [UpiLogo, RazorpayLogo],
  },
  {
    icon: 'analytics',
    title: 'Real Sales Analytics',
    text: 'Revenue, repeat rate, best sellers and low stock — computed directly from your actual recorded orders, never faked.',
    logos: [MarketMateLogo],
  },
];

const STEPS = [
  { n: '1', t: 'Register your business', d: 'Name, category, location and language — two minutes, no card.' },
  { n: '2', t: 'Add your products', d: 'Price, cost and stock. Profit margin is calculated for you.' },
  { n: '3', t: 'Let AI craft the campaign', d: 'Generate copy, design posters and price bundles from real margins.' },
  { n: '4', t: 'Grow with real data', d: 'See what sells, who comes back, and what to do next.' },
];

const MODULES = [
  {
    name: 'Business profile & storefront',
    route: '/app/business',
    desc: 'Publish a clean public storefront link with your brand logo, social links, and catalog ready for customer orders.',
    logos: [MarketMateLogo, GoogleMapsLogo],
  },
  {
    name: 'Product & stock management',
    route: '/app/products',
    desc: 'Track unit production, packaging, and delivery costs alongside live low-stock alerts.',
    logos: [SupabaseLogo],
  },
  {
    name: 'AI selling assistant',
    route: '/app/marketing',
    desc: 'Generate descriptions, USPs, hashtags, and ad headlines in 10 regional languages with claim screening.',
    logos: [GeminiLogo, InstagramLogo, WhatsAppLogo],
  },
  {
    name: 'Poster & ad studio',
    route: '/app/marketing',
    desc: 'Drop your own product photo into Instagram Square, Story, Facebook, or WhatsApp Status PNG templates.',
    logos: [InstagramLogo, FacebookLogo, WhatsAppLogo],
  },
  {
    name: 'Campaign planner',
    route: '/app/campaigns',
    desc: 'Build 14-day or custom campaign schedules with channel budget splits and live ROI logging.',
    logos: [FacebookLogo, InstagramLogo, GeminiLogo],
  },
  {
    name: 'Combo & bundle engine',
    route: '/app/bundles',
    desc: 'Create profitable gift boxes and multi-item combos with automatic margin protection.',
    logos: [MarketMateLogo],
  },
  {
    name: 'Customer segmentation',
    route: '/app/customers',
    desc: 'Group buyers into Champions, Repeat, New, and At-Risk tiers based on real order frequency.',
    logos: [WhatsAppLogo, SupabaseLogo],
  },
  {
    name: 'Loyalty & referrals',
    route: '/app/loyalty',
    desc: 'Configure points per rupee, Bronze-to-Platinum tiers, and verified referral code rewards.',
    logos: [UpiLogo, RazorpayLogo],
  },
  {
    name: 'Order management',
    route: '/app/orders',
    desc: 'Manage storefront and manual orders, transition fulfillment stages, and issue payment links.',
    logos: [RazorpayLogo, UpiLogo],
  },
  {
    name: 'WhatsApp & social sharing',
    route: '/app/marketing',
    desc: 'Generate tailored messages and open pre-filled WhatsApp click-to-chat links for customers.',
    logos: [WhatsAppLogo],
  },
  {
    name: 'Review analyzer',
    route: '/app/reviews',
    desc: 'Moderate verified buyer reviews and extract recurring praise and improvement themes.',
    logos: [GeminiLogo],
  },
  {
    name: 'Sales & demand analytics',
    route: '/app/analytics',
    desc: 'Inspect 90-day revenue trends, best sellers, repeat purchase rates, and category shares.',
    logos: [MarketMateLogo],
  },
  {
    name: 'Pricing assistant',
    route: '/app/pricing',
    desc: 'Model packaging, delivery, and platform fees to protect your target margin before discounting.',
    logos: [RazorpayLogo],
  },
  {
    name: 'Festival marketing calendar',
    route: '/app/festivals',
    desc: 'Plan ahead for Indian festivals with tailored gift box angles and custom local sale dates.',
    logos: [GoogleMapsLogo, GeminiLogo],
  },
  {
    name: 'Competitor intelligence',
    route: '/app/competitors',
    desc: 'Compare your own product prices against local competitors you log with SWOT takeaways.',
    logos: [GeminiLogo],
  },
];

const STATS = [
  { v: '15', l: 'growth modules' },
  { v: '8+', l: 'real channel integrations' },
  { v: '100%', l: 'real order analytics' },
  { v: '1', l: 'unified workspace' },
];

export default function LandingPage() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const heroRef = useRef(null);

  const [selectedProdIdx, setSelectedProdIdx] = useState(0);
  const [heroChannel, setHeroChannel] = useState('analytics');
  const [activeChannelId, setActiveChannelId] = useState(CHANNELS[0].id);
  const [activeModuleIdx, setActiveModuleIdx] = useState(0);
  const [showcaseCat, setShowcaseCat] = useState('All');
  const [showcaseSort, setShowcaseSort] = useState('popular');
  const [inspectItem, setInspectItem] = useState(null);
  const [bagCount, setBagCount] = useState(() => loadCart().reduce((s, i) => s + i.quantity, 0));
  const [addedProductId, setAddedProductId] = useState(null);

  const selectedProd = HERO_PRODUCTS[selectedProdIdx];
  const activeChannel = CHANNELS.find((c) => c.id === activeChannelId) || CHANNELS[0];
  const activeModule = MODULES[activeModuleIdx] || MODULES[0];

  const visibleShowcase = useMemo(() => {
    const list = SHOWCASE_PRODUCTS.filter((p) => showcaseCat === 'All' || p.category === showcaseCat);
    if (showcaseSort === 'low') return [...list].sort((a, b) => a.price - b.price);
    if (showcaseSort === 'high') return [...list].sort((a, b) => b.price - a.price);
    return list;
  }, [showcaseCat, showcaseSort]);

  const addShowcaseToBag = (item) => {
    const prev = loadCart();
    const found = prev.find((i) => i.id === item.id);
    const next = found
      ? prev.map((i) => (i.id === item.id ? { ...i, quantity: i.quantity + 1 } : i))
      : [
          ...prev,
          {
            id: item.id,
            name: item.name,
            price: item.price,
            quantity: 1,
            image_url: item.image_url,
            category_name: item.category,
          },
        ];
    saveCart(next);
    setBagCount(next.reduce((s, i) => s + i.quantity, 0));
    setAddedProductId(item.id);
    window.setTimeout(() => {
      setAddedProductId((cur) => (cur === item.id ? null : cur));
    }, 1200);
  };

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
          <MarketMateLogo size={34} />
          <span>MarketMate AI</span>
        </Link>
        <nav className="landing__links" aria-label="Primary navigation">
          <a href="#showcase">Products</a>
          <a href="#channels">Integrations</a>
          <a href="#features">Features</a>
          <a href="#modules">Modules</a>
        </nav>
        <div className="landing__actions">
          <Link to="/login" className="btn btn--ghost">Sign in</Link>
          <Link to={isAuthenticated ? '/app/dashboard' : '/register'} className="btn btn--primary">
            {isAuthenticated ? 'Dashboard' : 'Start free'}
          </Link>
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
              <Link to={isAuthenticated ? '/app/dashboard' : '/register'} className="btn btn--primary btn--lg">
                {isAuthenticated ? 'Open your dashboard' : 'Create your free account'}
              </Link>
              <Link to={`/store/${DEMO_STORE_ID}`} className="btn btn--secondary btn--lg">
                Explore live storefront
              </Link>
            </div>
            <div className="hero__logos-row" aria-label="Supported channels and integrations">
              <span className="tiny muted">Connects with</span>
              <div className="hero__logos-cluster">
                <button type="button" className="logo-pill-btn" onClick={() => setHeroChannel('whatsapp')} title="Preview WhatsApp promo">
                  <WhatsAppLogo size={20} />
                  <span>WhatsApp</span>
                </button>
                <button type="button" className="logo-pill-btn" onClick={() => setHeroChannel('instagram')} title="Preview Instagram post">
                  <InstagramLogo size={20} />
                  <span>Instagram</span>
                </button>
                <button type="button" className="logo-pill-btn" onClick={() => navigate('/login')} title="Sign in for Gemini AI">
                  <GeminiLogo size={20} />
                  <span>Gemini AI</span>
                </button>
                <button type="button" className="logo-pill-btn" onClick={() => navigate(`/store/${DEMO_STORE_ID}`)} title="Preview UPI & Razorpay checkout">
                  <RazorpayLogo size={20} />
                  <span>Razorpay</span>
                </button>
                <button type="button" className="logo-pill-btn" onClick={() => navigate(`/store/${DEMO_STORE_ID}`)} title="Preview UPI storefront checkout">
                  <UpiLogo size={20} />
                  <span>UPI</span>
                </button>
              </div>
            </div>
          </div>

          <div className="hero__visual">
            <div className="mock mock--main">
              <div className="mock__bar">
                <div className="mock__dots">
                  <span /><span /><span />
                </div>
                <div className="mock__tabs" role="tablist" aria-label="Interactive workbench preview">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={heroChannel === 'analytics'}
                    className={`mock__tab${heroChannel === 'analytics' ? ' is-active' : ''}`}
                    onClick={() => setHeroChannel('analytics')}
                  >
                    Sales
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={heroChannel === 'whatsapp'}
                    className={`mock__tab${heroChannel === 'whatsapp' ? ' is-active' : ''}`}
                    onClick={() => setHeroChannel('whatsapp')}
                  >
                    <WhatsAppLogo size={14} /> WhatsApp
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={heroChannel === 'instagram'}
                    className={`mock__tab${heroChannel === 'instagram' ? ' is-active' : ''}`}
                    onClick={() => setHeroChannel('instagram')}
                  >
                    <InstagramLogo size={14} /> Instagram
                  </button>
                </div>
              </div>

              <div className="mock__body">
                <div className="mock__stat-row">
                  <div className="flex-center gap-1" style={{ minWidth: 0 }}>
                    <div className="mock__hero-thumb">
                      <img src={selectedProd.image} alt={selectedProd.name} referrerPolicy="no-referrer" />
                    </div>
                    <div className="mock__stat">
                      <small>{selectedProd.name}</small>
                      <strong>{selectedProd.revenue}</strong>
                      <span className="mock__up">▲ 18%</span>
                    </div>
                  </div>
                  <Link to="/login" className="btn btn--secondary btn--sm">
                    Demo login ↗
                  </Link>
                </div>

                {heroChannel === 'analytics' && (
                  <div className="mock__chart" aria-label="7-day order velocity">
                    {selectedProd.bars.map((h, i) => (
                      <span key={i} style={{ height: `${h}%` }} />
                    ))}
                  </div>
                )}

                {heroChannel === 'whatsapp' && (
                  <div className="mock__preview-card mock__preview-card--wa">
                    <div className="flex-center gap-1 mb-1">
                      <WhatsAppLogo size={18} />
                      <strong className="small">WhatsApp Broadcast Draft</strong>
                    </div>
                    <p className="small mb-0">{selectedProd.whatsapp}</p>
                  </div>
                )}

                {heroChannel === 'instagram' && (
                  <div className="mock__preview-card mock__preview-card--ig">
                    <div className="flex-center gap-1 mb-1">
                      <InstagramLogo size={18} />
                      <strong className="small">Instagram Caption Draft</strong>
                    </div>
                    <p className="small mb-0">{selectedProd.instagram}</p>
                  </div>
                )}

                <div className="mock__rows" role="list" aria-label="Select a product to preview">
                  {HERO_PRODUCTS.map((p, idx) => (
                    <button
                      key={p.id}
                      type="button"
                      className={`mock__row${idx === selectedProdIdx ? ' is-selected' : ''}`}
                      onClick={() => setSelectedProdIdx(idx)}
                    >
                      <img src={p.image} alt="" className="mock__row-thumb" referrerPolicy="no-referrer" />
                      <span>{p.name}</span>
                      <b>{p.sold}</b>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mock mock--float mock--ai mm-float">
              <div className="flex-center gap-1 mb-1">
                <GeminiLogo size={18} />
                <strong>AI suggestion</strong>
              </div>
              <p>{selectedProd.bundle}</p>
            </div>

            <Link to={`/store/${DEMO_STORE_ID}`} className="mock mock--float mock--order mm-float-alt">
              <RazorpayLogo size={26} />
              <div>
                <strong>Live storefront</strong>
                <small>UPI &amp; COD checkout →</small>
              </div>
            </Link>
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

      <section className="section" id="showcase">
        <Reveal className="section__head">
          <span className="section__eyebrow">Real homemade catalogue</span>
          <h2>Small-batch pickles, stone-ground spices &amp; traditional sweets</h2>
          <p>
            Every item below is a live product from Sharma&apos;s Homemade Kitchen. Hover to inspect
            craft details, view pure ingredients, or add straight to the storefront bag.
          </p>
        </Reveal>

        <div className="showcase__bar">
          <div className="showcase__tabs" role="tablist" aria-label="Filter homemade products">
            {SHOWCASE_CATS.map((cat) => (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={showcaseCat === cat}
                className={`showcase__tab${showcaseCat === cat ? ' is-active' : ''}`}
                onClick={() => setShowcaseCat(cat)}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="showcase__actions">
            <select
              className="select"
              value={showcaseSort}
              onChange={(e) => setShowcaseSort(e.target.value)}
              aria-label="Sort showcase products"
              style={{ width: 'auto', minWidth: 168 }}
            >
              <option value="popular">Sort: Popular</option>
              <option value="low">Price: Low to High</option>
              <option value="high">Price: High to Low</option>
            </select>

            <Link to={`/store/${DEMO_STORE_ID}`} className="btn btn--secondary btn--sm">
              {bagCount > 0 ? `Storefront bag (${bagCount}) →` : 'Open full storefront →'}
            </Link>
          </div>
        </div>

        <div className="showcase__grid">
          {visibleShowcase.map((item) => {
            const isAdded = addedProductId === item.id;
            return (
              <article
                key={item.id}
                className="showcase-card tilt-card"
                onPointerMove={attachCardLightEffect}
                onPointerLeave={resetCardLightEffect}
              >
                <button
                  type="button"
                  className="showcase-card__media"
                  onClick={() => setInspectItem(item)}
                  aria-label={`Inspect ${item.name}`}
                >
                  <HomemadeProductVisual
                    src={item.image_url}
                    name={item.name}
                    categoryName={item.category}
                    tags={item.tags}
                  />
                  <span className="showcase-card__inspect">Inspect craft</span>
                </button>

                <div className="showcase-card__body">
                  <div className="showcase-card__meta">
                    <span className="showcase-card__cat">{item.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.weight}</span>
                  </div>
                  <h3>{item.name}</h3>
                  <p className="showcase-card__desc">{item.short_description}</p>
                  <div className="showcase-card__foot">
                    <div>
                      <strong className="showcase-card__price">{inr(item.price)}</strong>
                      <span className="showcase-card__craft">{item.craftNote}</span>
                    </div>
                    <button
                      type="button"
                      className={`btn btn--sm ${isAdded ? 'btn--secondary' : 'btn--primary'}`}
                      onClick={() => addShowcaseToBag(item)}
                    >
                      {isAdded ? 'Added ✓' : 'Add to bag'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="section" id="channels">
        <Reveal className="section__head">
          <span className="section__eyebrow">Connected ecosystem</span>
          <h2>Click any app to see how it powers your store</h2>
          <p>
            From WhatsApp promos and Instagram posters to Razorpay and UPI checkout,
            every integration works inside a single workflow.
          </p>
        </Reveal>

        <div className="ecosystem-layout">
          <div className="ecosystem-grid" role="tablist" aria-label="Ecosystem integrations">
            {CHANNELS.map((ch) => {
              const Logo = ch.Logo;
              const isSelected = ch.id === activeChannel.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className={`ecosystem-tile${isSelected ? ' is-active' : ''}`}
                  onClick={() => setActiveChannelId(ch.id)}
                >
                  <Logo size={32} />
                  <div className="ecosystem-tile__text">
                    <strong>{ch.name}</strong>
                    <span>{ch.role}</span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="ecosystem-detail card">
            <div className="flex-center gap-2 mb-2">
              <activeChannel.Logo size={42} />
              <div>
                <h3 className="mb-0">{activeChannel.name}</h3>
                <div className="small muted">{activeChannel.role}</div>
              </div>
            </div>
            <p className="muted">{activeChannel.detail}</p>
            <div className="flex-center gap-1 mt-2">
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={() => navigate(isAuthenticated ? activeChannel.route : '/login')}
              >
                {isAuthenticated ? `Open ${activeChannel.name} workflow` : 'Try in demo workspace'}
              </button>
              <Link to={`/store/${DEMO_STORE_ID}`} className="btn btn--secondary btn--sm">
                View live storefront
              </Link>
            </div>
          </div>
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
              <div className="feature__top">
                <span className="feature__icon">
                  <NavIcon name={f.icon} size={22} />
                </span>
                <div className="feature__logos" aria-hidden="true">
                  {f.logos.map((LogoComp, i) => (
                    <LogoComp key={i} size={22} />
                  ))}
                </div>
              </div>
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
          <p>Select any module below to inspect what it automates and jump straight in.</p>
        </Reveal>
        <div className="module-cloud" role="tablist" aria-label="Platform modules">
          {MODULES.map((m, idx) => (
            <button
              key={m.name}
              type="button"
              role="tab"
              aria-selected={idx === activeModuleIdx}
              className={`module-chip${idx === activeModuleIdx ? ' is-active' : ''}`}
              onClick={() => setActiveModuleIdx(idx)}
            >
              {m.name}
            </button>
          ))}
        </div>

        <div className="module-spotlight card mt-2">
          <div className="flex-between gap-2">
            <div className="flex-center gap-2">
              <div className="module-spotlight__logos">
                {activeModule.logos.map((LogoComp, i) => (
                  <LogoComp key={i} size={28} />
                ))}
              </div>
              <div>
                <h3 className="mb-0">{activeModule.name}</h3>
                <p className="muted small mb-0">{activeModule.desc}</p>
              </div>
            </div>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => navigate(isAuthenticated ? activeModule.route : '/login')}
            >
              {isAuthenticated ? 'Open module →' : 'Sign in to try →'}
            </button>
          </div>
        </div>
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
              <MarketMateLogo size={30} />
              <span>MarketMate AI</span>
            </div>
            <p className="muted small" style={{ maxWidth: 340 }}>
              AI-powered marketing, sales and business growth for homemade product
              businesses.
            </p>
          </div>
          <div className="landing__footer-cols">
            <div>
              <strong>Product</strong>
              <a href="#channels">Integrations</a>
              <a href="#features">Features</a>
              <a href="#modules">Modules</a>
              <a href="#how">How it works</a>
            </div>
            <div>
              <strong>Get started</strong>
              <Link to="/register">Create account</Link>
              <Link to="/login">Sign in</Link>
              <Link to={`/store/${DEMO_STORE_ID}`}>Live storefront</Link>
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

      <Modal
        open={Boolean(inspectItem)}
        title={inspectItem?.name || ''}
        onClose={() => setInspectItem(null)}
        footer={
          inspectItem && (
            <>
              <button type="button" className="btn btn--ghost" onClick={() => setInspectItem(null)}>
                Close
              </button>
              <Link to={`/store/${DEMO_STORE_ID}`} className="btn btn--secondary">
                View in Storefront
              </Link>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => {
                  addShowcaseToBag(inspectItem);
                  setInspectItem(null);
                }}
              >
                Add to bag · {inr(inspectItem.price)}
              </button>
            </>
          )
        }
      >
        {inspectItem && (
          <div className="showcase-modal">
            <div className="showcase-modal__media">
              <HomemadeProductVisual
                src={inspectItem.image_url}
                name={inspectItem.name}
                categoryName={inspectItem.category}
                tags={inspectItem.tags}
              />
            </div>
            <div>
              <div className="flex-between mb-1">
                <strong style={{ fontFamily: 'var(--font-display)', fontSize: '1.45rem' }}>
                  {inr(inspectItem.price)}
                </strong>
                <span className="tiny muted">
                  {inspectItem.category} · {inspectItem.weight}
                </span>
              </div>
              <p className="small">{inspectItem.short_description}</p>
              <div className="product-detail__block">
                <strong className="small">Pure ingredients</strong>
                <p className="small muted" style={{ margin: '0.2rem 0 0' }}>{inspectItem.ingredients}</p>
              </div>
              <div className="product-detail__block">
                <strong className="small">Storage &amp; margin</strong>
                <p className="small muted" style={{ margin: '0.2rem 0 0' }}>
                  {inspectItem.shelfLife} Est. owner profit per pack: {inr(inspectItem.price - inspectItem.unitCost)}.
                </p>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
