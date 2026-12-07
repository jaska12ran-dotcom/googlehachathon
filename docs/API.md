# API Reference — MarketMate AI Backend

Base URL: `http://localhost:5000/api`

All responses are JSON:

```jsonc
// success
{ "success": true, "data": …, "message": "…", "meta": { "total": 0, "page": 1, "per_page": 50 } }

// failure
{ "success": false, "error": { "code": "validation_error", "message": "…", "details": [ { "field": "price", "message": "…" } ] } }
```

**Authentication:** send `Authorization: Bearer <supabase-access-token>` on every
route marked 🔒. The token comes from `POST /api/auth/login`.

**Health:** `GET /api/health` → `{ supabase_configured, gemini_configured, razorpay_configured }`

---

## Auth — `/api/auth`

| Method | Path | Auth | Body / Notes |
|---|---|---|---|
| POST | `/register` | – | `{ email, password, full_name }` → creates user + profile + session |
| POST | `/login` | – | `{ email, password }` → `{ access_token, refresh_token, expires_in, user }` |
| POST | `/refresh` | – | `{ refresh_token }` → new tokens |
| POST | `/logout` | 🔒 | clears session |
| GET | `/me` | 🔒 | → `{ user, profile, businesses }` |
| POST | `/profile` | 🔒 | `{ full_name?, phone?, avatar_url?, preferred_language? }` |

## Business — `/api/business`

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/` | 🔒 | list own businesses |
| POST | `/` | 🔒 | create (`BusinessIn` schema) |
| GET | `/:id` | 🔒 | owner-checked |
| PUT/PATCH | `/:id` | 🔒 | partial update |
| DELETE | `/:id` | 🔒 | cascades to all child rows |
| POST | `/:id/logo` | 🔒 | multipart `file`, validated by magic bytes → Supabase Storage |

## Products — `/api/products`

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/` | 🔒 | `?business_id&q&category_id&low_stock&page&per_page` → items + `meta` |
| POST | `/` | 🔒 | creates product, records opening stock |
| GET/PUT/DELETE | `/:id` | 🔒 | owner-checked |
| POST | `/:id/image` | 🔒 | multipart `file` |
| GET | `/categories` | 🔒 | `?business_id` |
| POST | `/categories` | 🔒 | `{ business_id, name, description? }` |
| DELETE | `/categories/:id` | 🔒 | |
| GET | `/alerts/low-stock` | 🔒 | `{ low_stock[], out_of_stock[] }` |
| GET | `/analytics/popular` | 🔒 | best sellers by real units sold |

Products carry computed fields: `total_cost`, `estimated_profit`,
`profit_margin_percent`, `is_loss_making`, `low_stock`, `out_of_stock`.

## Marketing — `/api/marketing`

| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/generate` | 🔒 | Step 3 — full copy set. Body `{ business_id, product_name, product_details, tone, language, product_id? }` |
| POST | `/save` | 🔒 | persist generated/edited content |
| GET | `/saved` | 🔒 | `?business_id&product_id` |
| DELETE | `/saved/:id` | 🔒 | |
| POST | `/poster` | 🔒 | Step 4 — copy + layout concept (owner's real photo is composited client-side) |
| POST | `/share` | 🔒 | Step 10 — `{ business_id, share_kind, product_name?, context?, tone?, language? }` |
| POST | `/whatsapp-link` | 🔒 | `{ phone, message }` → `{ url }` wa.me deep link |

**Tones:** `professional, friendly, emotional, festival, offer, premium`
**Share kinds:** `whatsapp_promo, share_link_message, festival_greeting, follow_up, repeat_reminder, launch_announcement, customer_thanks`

All Gemini output passes `screen_claims()` which strips unverified health,
nutritional, organic and certification claims; `flagged_claims_removed` is
returned so you can see it happened.

## Campaigns — `/api/campaigns`

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/` | 🔒 | `?business_id&status` |
| POST | `/` | 🔒 | create |
| POST | `/plan` | 🔒 | Step 5 — AI plan, **not** saved until you POST `/` |
| GET/PUT/DELETE | `/:id` | 🔒 | |
| POST | `/:id/status` | 🔒 | `{ status }` ∈ Draft, Active, Paused, Completed, Cancelled |
| POST | `/:id/performance` | 🔒 | upserts by date |
| GET | `/:id/calendar` | 🔒 | planned posts + actual results merged |

## Customers — `/api/customers`

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET/POST | `/` | 🔒 | list / create |
| GET/PUT/DELETE | `/:id` | 🔒 | → `{ customer, orders[], loyalty_transactions[], referrals[] }` |
| GET | `/segments` | 🔒 | Step 7 — computed live from real order behaviour, persisted |
| POST | `/segments` | 🔒 | force recompute |
| GET/POST | `/reviews` | 🔒 | Step 11 inputs |
| PATCH/DELETE | `/reviews/:id` | 🔒 | moderation |
| POST | `/reviews/analyze` | 🔒 | → `{ summary, recommendations[] }` |

**Segments:** `new, repeat, high_value, inactive, frequent, promo_responsive, category_interested`
— each with a marketing suggestion and `consented_count`. The response includes
`privacy_note`: outreach must respect `marketing_consent`.

## Orders — `/api/orders`

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/` | 🔒 | `?business_id&status&q&page&per_page` |
| POST | `/` | 🔒 | **Checkout** — validates stock server-side, prices from stored prices |
| GET | `/:id` | 🔒 | with line items |
| POST | `/:id/status` | 🔒 | `{ status, reason?, mark_paid? }` — cancelling restocks automatically |
| PATCH | `/:id` | 🔒 | address / notes / payment fields |
| DELETE | `/:id` | 🔒 | only Pending or Cancelled |
| POST | `/:id/payment/link` | 🔒 | Razorpay link, or `{ configured:false, message }` |

**Checkout body:** `{ business_id, customer_name, customer_email?, delivery_phone,
delivery_address, delivery_city, payment_method, notes?, items:[{product_id,quantity}],
referral_code?, redeem_points? }`

Server-side guarantees:
- stock re-checked at purchase time (422 lists any shortfall per product)
- totals computed from stored prices, never from the client
- loyalty points redeemed and earned **exactly once**
- referral marked Completed on first order
- owner notified via `notifications`

**Statuses:** `Pending, Confirmed, Preparing, Shipped, Delivered, Cancelled`

## Analytics — `/api/analytics`

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/dashboard` | 🔒 | `?business_id&days` → summary, best sellers, low performers, monthly sales, statuses, stock, growth |
| GET | `/insights` | 🔒 | data-grounded insights only |
| GET | `/monthly` | 🔒 | trend series |
| GET | `/inventory` | 🔒 | low / out of stock |
| GET | `/campaign-performance` | 🔒 | with CTR + ROAS |
| GET | `/customer-growth` | 🔒 | |

`source: "actual_sales_data"` — every figure traces to real rows.

## Loyalty — `/api/loyalty`

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET/PUT | `/rules` | 🔒 | points per ₹, redeem cap, min redeem, signup/referral bonus, tiers |
| GET | `/transactions` | 🔒 | `?customer_id` |
| POST | `/adjust` | 🔒 | `{ customer_id, points, reason, idempotency_key? }` — 409 on duplicate claim |
| GET/POST | `/referrals` | 🔒 | generate unique code |
| POST | `/referrals/redeem` | 🔒 | 409 on reused code, self-referral or duplicate customer |
| GET | `/summary` | 🔒 | totals, tier distribution, top members |

## Recommendations — `/api/recommendations`

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET/PATCH | `/` / `/:id` | 🔒 | stored AI recommendations, accept/dismiss |
| POST | `/bundles` | 🔒 | Step 6 — suggestions with verified cost/profit math |
| POST | `/bundles/save` | 🔒 | **server recomputes**; 422 if it would lose money |
| GET/PATCH/DELETE | `/bundles…` | 🔒 | list / update status / delete |
| POST | `/pricing` | 🔒 | Step 13 — pure calculation, never mutates stored prices |
| GET | `/festivals` | 🔒 | built-in Indian festival calendar + owner's own dates |
| POST/DELETE | `/festivals…` | 🔒 | custom business dates |
| POST | `/festivals/plan` | 🔒 | AI or rule-based festival campaign plan |
| POST | `/competitor-analysis` | 🔒 | Step 15 — SWOT from **owner-supplied** data only |

## Storefront — `/api/storefront` (public)

| Method | Path | Notes |
|---|---|---|
| GET | `/products` | published + available only; cost fields never exposed |
| GET | `/products/:id` | product + approved reviews + average rating |
| GET | `/business/:id` | public-safe business subset |
| GET | `/business/:id/categories` | |
| GET | `/business/:id/bundles` | only `status: Active` |
| POST | `/reviews` | requires a valid `order_number` (+ phone) — verified purchase, one per order+product |
| GET | `/track` | `?order_number&phone` — both required for privacy |

---

## Error codes

| HTTP | `code` | Meaning |
|---|---|---|
| 400 | `bad_request` | malformed request |
| 401 | `unauthorized` | missing/expired token |
| 403 | `forbidden` | not the owner |
| 404 | `not_found` | missing or not owned |
| 409 | `conflict` | duplicate / already redeemed |
| 413 | `payload_too_large` | upload > 6 MB |
| 422 | `validation_error` | see `error.details[]` |
| 429 | `rate_limited` | slow down |
| 500 | `server_error` | unexpected (no stack trace leaked) |
| 502 | `upstream_error` | Gemini/Supabase failed |
| 503 | `not_configured` | missing integration — message says which env var |
