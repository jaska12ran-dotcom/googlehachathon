# Deployment Guide — MarketMate AI

Three pieces to deploy: **Supabase** (database), **backend** (Flask API),
**frontend** (React).

---

## 1. Supabase

Already hosted — no deployment needed.

1. Verify both migrations ran: **Database → Tables** should show 20 tables.
2. Verify RLS is on for every table (**Authentication → Policies**).
3. Confirm the `product-images` bucket exists and is **public**.
4. Keep the `service_role` key only in the backend environment — never in
   the frontend, never in git.

---

## 2. Backend (Flask)

Any Python host works — Render, Railway, PythonAnywhere, Fly.io, AWS.

### Render (recommended, free tier available)

1. **New → Web Service** → connect your GitHub repo.
2. Settings:
   - **Root directory:** `backend`
   - **Build command:** `pip install -r requirements.txt`
   - **Start command:** `gunicorn app:create_app()`
3. **Environment** → add every variable from `backend/.env.example`:

   | Key | Notes |
   |---|---|
   | `SUPABASE_URL` | Project URL |
   | `SUPABASE_ANON_KEY` | anon key |
   | `SUPABASE_SERVICE_ROLE_KEY` | service role key |
   | `SUPABASE_JWT_SECRET` | JWT secret |
   | `GEMINI_API_KEY` | Gemini key |
   | `GEMINI_MODEL` | `gemini-2.0-flash` |
   | `FLASK_SECRET_KEY` | long random string |
   | `FLASK_ENV` | `production` |
   | `FLASK_DEBUG` | `0` |
   | `CORS_ORIGINS` | your frontend URL, e.g. `https://yourapp.vercel.app` |

4. Deploy, then check `https://<your-service>.onrender.com/api/health`.

> **Important:** the app factory is `create_app`, so gunicorn is started as
> `gunicorn app:create_app()`. If your host needs a module-level app, use
> `run:app` instead (run.py exposes `app`).

### PythonAnywhere

- Upload the `backend/` folder, create a virtualenv, `pip install -r requirements.txt`.
- Set env vars in the **Web** tab → *Environment variables*.
- WSGI configuration: `application = app:create_app()` (callable, no parens in
  some setups — use `app.app` if pointing at `run.py`).

### Health check

```
GET /api/health
{
  "success": true,
  "supabase_configured": true,
  "gemini_configured": true,
  "razorpay_configured": false
}
```

---

## 3. Frontend (React + Vite)

### Vercel (recommended)

1. **New Project** → import repo.
2. Settings:
   - **Root directory:** `frontend`
   - **Framework preset:** Vite
   - **Build command:** `npm run build`
   - **Output directory:** `dist`
3. **Environment Variables** (Production *and* Preview):

   | Key | Value |
   |---|---|
   | `VITE_API_BASE_URL` | `https://<your-backend>.onrender.com/api` |
   | `VITE_SUPABASE_URL` | your Supabase project URL |
   | `VITE_SUPABASE_ANON_KEY` | anon key |

4. Deploy.

### Netlify

- Base directory: `frontend`
- Build: `npm run build`
- Publish: `dist`
- Add the same three env vars.

### Local production build

```bash
cd frontend
npm run build
npm run preview      # serves dist/ on :4173
```

---

## 4. Post-deploy checklist

- [ ] `GET <backend>/api/health` returns `supabase_configured: true`
- [ ] Register a new account in the deployed frontend
- [ ] Create a business, add a product, upload an image
- [ ] Confirm the image URL loads from Supabase Storage
- [ ] Settings → Integrations shows Supabase **Ready**
- [ ] With `GEMINI_API_KEY` set, generate marketing copy once
- [ ] Place a test order from `/store/<businessId>` and confirm stock decrements
- [ ] Confirm the storefront never shows production cost fields
- [ ] Test at 375 px width — sidebar collapses, tables scroll

---

## 5. HTTPS & CORS

- Render and Vercel both serve HTTPS by default.
- Set `CORS_ORIGINS` on the backend to your **exact** frontend origin
  (comma-separated, no trailing slash).
- Supabase → **Authentication → URL Configuration** → add your frontend URL to
  *Site URL* and *Redirect URLs* so login redirects work.

---

## 6. Environment variable safety

```
✅  backend/.env                 (git-ignored)
✅  Render → Environment tab
✅  Vercel → Project Settings → Environment Variables

❌  frontend source code
❌  VITE_SUPABASE_SERVICE_ROLE_KEY
❌  GEMINI_API_KEY in the browser
❌  any .env committed to git
```

If a secret is ever committed, **rotate it immediately** in the provider
dashboard — deleting it from git history is not enough.

---

## 7. Scaling notes

| Concern | Approach |
|---|---|
| SQLite / memory rate-limit store | Swap `storage_uri` in `extensions.py` to Redis in production |
| Gemini latency | Responses are cached nowhere — consider adding a short TTL cache for identical prompts |
| Analytics queries | `analytics_service` loads orders per request; add a materialised view if orders exceed ~50k |
| File storage | Supabase Storage free tier: 1 GB — upgrade for heavy image use |
