# MarketMate AI

**AI-powered marketing, sales & business growth platform for homemade product businesses.**

MarketMate AI helps small homemade-product sellers — pickles, spices, sweets, dairy,
crafts, natural skincare and organic goods — promote products, attract customers,
improve conversions, manage orders and make better decisions from real data.

> **Core principle:** every dashboard number comes from your own recorded orders.
> AI output is always labelled as a suggestion and is never presented as a fact.

---

## Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, React Router 6, Recharts, Supabase JS |
| Backend | Python, Flask, Flask-CORS, Flask-Limiter, Pydantic |
| Database | Supabase PostgreSQL + Auth + Storage + Row Level Security |
| AI | Google Gemini API (all calls proxied through the backend) |
| Analytics | Python, Pandas, NumPy |

---

## Repository layout

```
marketmate/
├── supabase/
│   ├── migrations/
│   │   ├── 0001_initial_schema.sql   # 20 tables, indexes, triggers
│   │   └── 0002_rls_policies.sql     # RLS policies + public views
│   └── seed.sql                      # Demo business with realistic data
│
├── backend/
│   ├── run.py                        # Entry point
│   ├── requirements.txt
│   ├── .env.example
│   └── app/
│       ├── __init__.py               # App factory, blueprints, health check
│       ├── config.py
│       ├── extensions.py             # CORS + rate limiting
│       ├── models/                   # Row shaping & computed fields
│       ├── routes/                   # 10 blueprints, all /api/*
│       │   ├── auth.py  business.py  products.py  marketing.py
│       │   ├── campaigns.py  customers.py  orders.py  analytics.py
│       │   ├── loyalty.py  recommendations.py  storefront.py
│       ├── services/                 # Business logic
│       │   ├── supabase_service.py   gemini_service.py
│       │   ├── marketing_service.py  analytics_service.py
│       │   ├── pricing_service.py    recommendation_service.py
│       └── utils/                    # errors, responses, security, validators
│
└── frontend/
    ├── package.json  vite.config.js  index.html
    └── src/
        ├── App.jsx  main.jsx
        ├── services/     # api.js (fetch wrapper), supabase.js
        ├── context/      # AuthContext, ToastContext
        ├── hooks/        # useApi, useAction
        ├── components/   # DashboardLayout, Modal, StatCard, …
        ├── pages/        # 20 pages
        └── styles/       # global.css (design system)
```

---

## Prerequisites

- **Python 3.10+**
- **Node.js 18+**
- A **Supabase** project (free tier works)
- A **Google Gemini** API key (free tier works) — optional, AI features pause without it

---

## 1. Database setup (Supabase)

1. Create a project at <https://supabase.com>.
2. Open **SQL Editor** and run, in order:
   - `supabase/migrations/0001_initial_schema.sql`
   - `supabase/migrations/0002_rls_policies.sql`
3. *(Optional but recommended for testing)* run `supabase/seed.sql`.
4. **Storage:** create a **public** bucket named `product-images`
   (Storage → New bucket → name `product-images` → Public bucket ON).
5. Copy from **Project Settings → API**:
   - Project URL
   - `anon` public key
   - `service_role` secret key
   - `JWT Secret`

---

## 2. Backend setup

```bash
cd backend
python -m venv venv

# macOS / Linux
source venv/bin/activate
# Windows
venv\Scripts\activate

pip install -r requirements.txt
cp .env.example .env      # then edit .env
```

Fill in `backend/.env`:

```ini
SUPABASE_URL=https://YOUR-PROJECT.supabase.co
SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
SUPABASE_JWT_SECRET=your-jwt-secret

GEMINI_API_KEY=your-gemini-api-key
GEMINI_MODEL=gemini-2.0-flash

FLASK_SECRET_KEY=a-long-random-string
CORS_ORIGINS=http://localhost:5173,http://localhost:3000
BACKEND_PORT=5000
```

Run:

```bash
python run.py
```

Verify: <http://localhost:5000/api/health>

---

## 3. Frontend setup

```bash
cd frontend
npm install
cp .env.example .env      # then edit .env
```

Fill in `frontend/.env`:

```ini
VITE_API_BASE_URL=http://localhost:5000/api
VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

Run:

```bash
npm run dev
```

Open <http://localhost:5173>.

> Only **public** Supabase keys belong in the frontend. The service-role key
> and the Gemini key live exclusively in `backend/.env`.

---

## 4. Demo data

If you ran `seed.sql`, sign in with:

| Field | Value |
|---|---|
| Email | `owner@marketmate.test` |
| Password | `password123` |

It loads a complete demo business — 8 products, 15 orders across 6 months,
7 reviews, 3 campaigns, segments, loyalty history and expenses — so every
chart and insight has real data to work with.

---

## Configuration status

The backend reports what is configured at `GET /api/health`, and the frontend
**Settings → Integrations status** shows the same live:

| Integration | Required | Without it |
|---|---|---|
| Supabase | **Yes** | Auth and all data fail; banner shown |
| Gemini | No | AI buttons disabled with a clear setup message; all other modules work |
| Razorpay | No | Orders run on Cash on Delivery |

Nothing is faked when a key is missing — you get an explicit configuration message.

---

## Feature map

| # | Step | Where |
|---|---|---|
| 1 | Business registration & profile | `/register`, `/app/business` |
| 2 | Product management | `/app/products` |
| 3 | AI product selling assistant | `/app/marketing` → Selling assistant |
| 4 | AI poster & ad studio | `/app/marketing` → Poster studio |
| 5 | Smart campaign planner | `/app/campaigns` |
| 6 | Smart combo & bundle generator | `/app/bundles` |
| 7 | Customer segmentation | `/app/customers` → Segments |
| 8 | Loyalty & referral system | `/app/loyalty` |
| 9 | Smart order management | `/app/orders`, `/checkout` |
| 10 | WhatsApp & social marketing | `/app/marketing` → Share messages |
| 11 | AI customer review analyzer | `/app/reviews` |
| 12 | AI sales & demand analytics | `/app/analytics` |
| 13 | AI smart pricing assistant | `/app/pricing` |
| 14 | Festival & seasonal marketing | `/app/festivals` |
| 15 | Local market & competitor intelligence | `/app/competitors` |
| — | Customer storefront | `/store/:businessId` |

---

## Security model

- **Supabase Auth** issues the JWT; the backend verifies it on every protected route.
- **Row Level Security** on all 20 tables — owners only ever see their own business rows,
  customers only their own orders.
- **Service-role key** stays on the server; authorization is re-checked in code
  (`fetch_business`) on every owner-scoped request.
- **Gemini is never called from the browser** — all AI traffic goes through Flask.
- **File uploads** are validated by magic bytes, not just extension, capped at 6 MB.
- **Rate limiting** via Flask-Limiter; structured errors without stack traces.
- **Payment card details are never stored** — Razorpay hosts the payment page.
- **No secrets in the repo** — `.env` files are git-ignored.

---

## Testing checklist

- [ ] Register → login → dashboard loads with real data
- [ ] Create / edit / delete a product; upload an image
- [ ] Generate AI content (needs `GEMINI_API_KEY`); copy and save it
- [ ] Plan a campaign and save it; add performance rows
- [ ] Generate bundles — verify no bundle shows negative profit
- [ ] Segments reflect your actual customer order counts
- [ ] Place an order from the storefront; stock decreases; points awarded once
- [ ] Cancel an order — stock returns, refund status set
- [ ] Referral cannot be redeemed twice; self-referral blocked
- [ ] Analytics totals match a manual sum of your orders
- [ ] Pricing assistant warns when a discount would lose money
- [ ] Storefront hides unpublished products and never exposes cost fields
- [ ] Mobile: sidebar collapses, tables scroll, forms usable at 375 px

---

## Deployment

See [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) for Vercel + Render/PythonAnywhere
and Supabase configuration, and [`docs/API.md`](docs/API.md) for the endpoint reference.

---

## Important disclaimers

- AI-generated copy, campaign plans and bundle ideas are **suggestions**. They are
  screened to remove unverified health, nutritional, organic and certification claims,
  but you should review them before publishing.
- Budget, reach and performance figures produced by the AI are **estimates, never guarantees**.
- Competitor analysis works **only** on information you type in. No private or
  scraped competitor data is accessed, and nothing is invented about competitors.
- Analytics are computed from **your recorded orders only** — never hardcoded.
