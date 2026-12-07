"""Recommendation engine (Steps 5, 6, 7, 11, 14, 15).

Deterministic calculations (bundle pricing, segmentation) are computed from
real rows. Where Gemini is used, its output is validated and screened.
"""
from datetime import datetime

from app.services import analytics_service, gemini_service, supabase_service as sb
from app.utils.errors import NotConfiguredError

# ---------------------------------------------------------------------
# Step 6: Smart combo & bundle generator (deterministic + AI naming)
# ---------------------------------------------------------------------
BUNDLE_DEFS = [
    ("family", "Family Combo Pack", 0.10),
    ("festival", "Festival Gift Box", 0.12),
    ("bestseller", "Best-Seller Combo", 0.08),
    ("budget", "Budget-Friendly Pack", 0.06),
    ("premium", "Premium Bundle", 0.15),
    ("bogo", "Buy 2 Get 1 Offer", 0.20),
    ("subscription", "Monthly Subscription Pack", 0.10),
]


def _product_metrics(business_id):
    """Aggregate sales per product from real order items."""
    orders = sb.select("orders", filters={"business_id": business_id}, select="id")
    order_ids = [o["id"] for o in orders]
    perf = {}
    if order_ids:
        items = sb.select(
            "order_items",
            filters={"order_id": order_ids},
            select="product_id,product_name,quantity,line_total",
        )
        for it in items:
            pid = it.get("product_id")
            if not pid:
                continue
            m = perf.setdefault(
                pid,
                {"name": it.get("product_name"), "qty": 0, "revenue": 0.0, "orders": 0},
            )
            m["qty"] += int(it.get("quantity") or 0)
            m["revenue"] += float(it.get("line_total") or 0)
            m["orders"] += 1
    return perf


def generate_bundles(business_id, bundle_type=None, max_discount_percent=20.0):
    """Suggest bundles with verified cost/profit math.

    A suggestion is never emitted if the discount would make profit negative.
    """
    products = sb.select(
        "products",
        filters={"business_id": business_id, "is_available": True},
        select="id,name,price,production_cost,packaging_cost,delivery_cost,stock,category_id",
    )
    if len(products) < 2:
        return {"bundles": [], "note": "At least two available products are needed to build bundles."}

    perf = _product_metrics(business_id)

    def cost_of(p):
        return float(p.get("production_cost") or 0) + float(
            p.get("packaging_cost") or 0
        )

    def margin_of(p):
        price = float(p.get("price") or 0)
        return price - cost_of(p)

    # Rank by sales, then by margin
    ranked = sorted(
        products,
        key=lambda p: (perf.get(p["id"], {}).get("qty", 0), margin_of(p)),
        reverse=True,
    )
    in_stock = [p for p in ranked if int(p.get("stock") or 0) > 0]
    if len(in_stock) < 2:
        in_stock = ranked

    suggested = []
    seen_signatures = set()

    for btype, label, base_discount in BUNDLE_DEFS:
        if bundle_type and btype != bundle_type:
            continue

        combo = _pick_combo(btype, in_stock, perf)
        if not combo or len(combo) < 2:
            continue

        sig = tuple(sorted(p["id"] for p in combo))
        if sig in seen_signatures:
            continue
        seen_signatures.add(sig)

        original = round(sum(float(p["price"]) for p in combo), 2)
        total_cost = round(sum(cost_of(p) for p in combo), 2)

        # Cap the discount so profit stays positive on the bundle price
        max_by_discount = min(base_discount, float(max_discount_percent) / 100.0)
        floor_price = total_cost * 1.05  # keep at least ~5% over cost
        bundle_price = round(original * (1 - max_by_discount), 2)
        if bundle_price < floor_price:
            bundle_price = round(floor_price, 2)

        discount_pct = round(((original - bundle_price) / original) * 100, 2) if original else 0
        profit = round(bundle_price - total_cost, 2)
        margin = round((profit / bundle_price) * 100, 2) if bundle_price else 0

        # Prevent unintended loss
        if profit <= 0:
            continue

        suggested.append({
            "bundle_type": btype,
            "name": label,
            "product_ids": [p["id"] for p in combo],
            "products": [
                {"id": p["id"], "name": p["name"], "price": float(p["price"]),
                 "cost": round(cost_of(p), 2)}
                for p in combo
            ],
            "original_price": original,
            "bundle_price": bundle_price,
            "total_cost": total_cost,
            "discount_percent": discount_pct,
            "estimated_profit": profit,
            "profit_margin_percent": margin,
            "customer_saving": round(original - bundle_price, 2),
            "units_sold_together": max(
                (perf.get(p["id"], {}).get("orders", 0) for p in combo), default=0
            ),
            "loss_risk": False,
        })

    # Enrich names/taglines with Gemini when available
    if suggested and gemini_service.is_configured():
        try:
            enriched = gemini_service.generate_json(
                "Suggest a catchy marketing tagline (max 10 words) for each bundle. "
                "Return JSON: {\"taglines\": [\"...\"]} matching this order:\n"
                + "\n".join(f"{i+1}. {b['name']}: " + ", ".join(p["name"] for p in b["products"])
                            for i, b in enumerate(suggested)),
                schema_hint={"type": "object",
                             "properties": {"taglines": {"type": "array", "items": {"type": "string"}}},
                             "required": ["taglines"]},
                temperature=0.8,
            )
            lines = enriched.get("taglines") or []
            for i, b in enumerate(suggested):
                if i < len(lines) and isinstance(lines[i], str) and lines[i].strip():
                    b["tagline"] = lines[i].strip()
        except Exception:
            pass  # taglines are optional enrichment

    return {
        "bundles": suggested,
        "note": (
            "Bundle prices are calculated from your actual product costs and prices. "
            "Every suggestion keeps a positive profit. Estimated results are not guaranteed."
        ),
    }


def _pick_combo(btype, products, perf):
    if not products:
        return []
    by_sales = sorted(products, key=lambda p: perf.get(p["id"], {}).get("qty", 0), reverse=True)
    by_price = sorted(products, key=lambda p: float(p.get("price") or 0))
    by_cat = {}
    for p in products:
        by_cat.setdefault(p.get("category_id"), []).append(p)

    if btype in ("bestseller",):
        return by_sales[:3]
    if btype in ("family", "festival", "subscription"):
        # one from the top categories for variety
        picked, seen = [], set()
        for p in by_sales:
            cid = p.get("category_id")
            if cid not in seen or len(picked) < 2:
                if p["id"] not in seen:
                    picked.append(p)
                    seen.add(p["id"])
            if len(picked) >= 4:
                break
        return picked or by_sales[:3]
    if btype == "budget":
        return by_price[:3]
    if btype == "premium":
        return by_price[-3:] if len(by_price) >= 3 else by_price
    if btype == "bogo":
        return by_sales[:3]
    return by_sales[:3]


# ---------------------------------------------------------------------
# Step 7: Customer segmentation (deterministic from real behaviour)
# ---------------------------------------------------------------------
def compute_segments(business_id):
    customers = sb.select(
        "customers",
        filters={"business_id": business_id},
        select="id,name,email,loyalty_points,loyalty_level,total_spent,total_orders,"
               "first_order_at,last_order_at,marketing_consent,tags",
    )
    if not customers:
        return {"segments": []}

    now = datetime.utcnow()
    segments = {k: [] for k in (
        "new", "repeat", "high_value", "inactive", "frequent",
        "promo_responsive", "category_interested",
    )}

    for c in customers:
        orders = int(c.get("total_orders") or 0)
        spent = float(c.get("total_spent") or 0)
        last = c.get("last_order_at")
        idle_days = None
        if last:
            try:
                last_dt = datetime.fromisoformat(str(last).replace("Z", "+00:00")).replace(tzinfo=None)
                idle_days = (now - last_dt).days
            except Exception:
                idle_days = None

        if orders <= 1:
            segments["new"].append(c)
        if orders >= 2:
            segments["repeat"].append(c)
        if orders >= 4 or spent >= 3000:
            segments["high_value"].append(c)
        if idle_days is not None and idle_days >= 60:
            segments["inactive"].append(c)
        if orders >= 3:
            segments["frequent"].append(c)
        tags = [str(t).lower() for t in (c.get("tags") or [])]
        if any(t in ("promo", "offer", "coupon", "deal") for t in tags):
            segments["promo_responsive"].append(c)
        if any(t in ("pickle-lover", "spice", "sweets", "snack") for t in tags):
            segments["category_interested"].append(c)

    meta = {
        "new": ("New Customers", "Ordered once or never reordered",
                "Welcome them with a first-order thank-you and a small repeat discount."),
        "repeat": ("Repeat Customers", "Have ordered more than once",
                   "Reward loyalty early — offer a bundle or early access to new launches."),
        "high_value": ("High-Value Customers", "4+ orders or high lifetime spend",
                       "Give VIP treatment: exclusive festive gift boxes and priority delivery."),
        "inactive": ("Inactive Customers", "No order in 60+ days",
                     "Send a win-back message with a limited comeback coupon."),
        "frequent": ("Frequent Buyers", "3+ orders",
                     "Invite them to a monthly subscription pack for predictable revenue."),
        "promo_responsive": ("Promotion Responders", "Tagged as offer-responsive",
                             "They convert well on deals — time offers around festivals."),
        "category_interested": ("Category Specialists", "Strong interest in one category",
                                "Cross-sell complementary items from that category."),
    }

    out = []
    for key, members in segments.items():
        if not members:
            continue
        name, desc, suggestion = meta[key]
        out.append({
            "segment_type": key,
            "name": name,
            "description": desc,
            "customer_count": len(members),
            "customer_ids": [m["id"] for m in members],
            "customers": [
                {"id": m["id"], "name": m.get("name"), "total_orders": m.get("total_orders"),
                 "total_spent": m.get("total_spent"),
                 "marketing_consent": m.get("marketing_consent")}
                for m in members
            ],
            "suggestion": suggestion,
            "consented_count": sum(1 for m in members if m.get("marketing_consent")),
        })

    return {
        "segments": out,
        "privacy_note": (
            "Marketing suggestions only apply to customers who gave marketing "
            "consent. Non-consenting customers are excluded from outreach lists."
        ),
    }


# ---------------------------------------------------------------------
# Step 11: Review analysis (deterministic summary + Gemini actions)
# ---------------------------------------------------------------------
def analyze_reviews(business_id, product_id=None):
    filters = {"business_id": business_id, "status": "Approved"}
    if product_id:
        filters["product_id"] = product_id
    reviews = sb.select(
        "product_reviews",
        filters=filters,
        select="id,rating,title,comment,product_id,created_at",
    )
    if not reviews:
        return {"total": 0, "message": "No approved reviews to analyse yet."}

    ratings = [int(r["rating"]) for r in reviews]
    avg = round(sum(ratings) / len(ratings), 2)

    positive = [r for r in reviews if int(r["rating"]) >= 4]
    negative = [r for r in reviews if int(r["rating"]) <= 2]
    neutral = [r for r in reviews if int(r["rating"]) == 3]

    keyword_hits = {"packaging": [], "delivery": [], "taste": [], "price": [], "freshness": []}
    for r in reviews:
        text = ((r.get("title") or "") + " " + (r.get("comment") or "")).lower()
        for kw, bucket in (("pack", "packaging"), ("deliver", "delivery"), ("ship", "delivery"),
                           ("taste", "taste"), ("flavour", "taste"), ("flavor", "taste"),
                           ("price", "price"), ("cost", "price"), ("fresh", "freshness")):
            if kw in text:
                keyword_hits[bucket].append(r)

    themes = []
    labels = {"packaging": "Packaging", "delivery": "Delivery", "taste": "Taste & quality",
              "price": "Price", "freshness": "Freshness"}
    for key, rows in keyword_hits.items():
        if rows:
            themes.append({"theme": labels[key], "mentions": len(rows)})

    complaints = []
    for r in negative:
        complaints.append({
            "rating": r["rating"],
            "comment": r.get("comment") or r.get("title") or "",
            "product_id": r.get("product_id"),
        })

    requested = []
    for r in reviews:
        text = ((r.get("title") or "") + " " + (r.get("comment") or "")).lower()
        if any(w in text for w in ("small pack", "smaller", "50g", "250", "request", "please add", "more variety")):
            requested.append(r.get("comment") or r.get("title"))

    return {
        "total": len(reviews),
        "average_rating": avg,
        "rating_distribution": {str(i): ratings.count(i) for i in range(1, 6)},
        "positive_count": len(positive),
        "negative_count": len(negative),
        "neutral_count": len(neutral),
        "themes": sorted(themes, key=lambda t: t["mentions"], reverse=True),
        "complaints": complaints[:10],
        "requested_products": requested[:10],
        "source": "actual_approved_reviews",
        "note": "Only approved customer reviews are analysed. No reviews are invented.",
    }


def review_recommendations(business_id, product_id=None):
    """Actionable improvement suggestions grounded in the review summary."""
    summary = analyze_reviews(business_id, product_id)
    if summary.get("total", 0) == 0:
        return {"recommendations": [], "summary": summary}

    recs = []
    dist = summary.get("rating_distribution", {})
    if summary["average_rating"] < 4.0:
        recs.append({
            "title": "Address recurring complaints before scaling ads",
            "body": (
                f"Average rating is {summary['average_rating']}/5 across "
                f"{summary['total']} reviews. Fix the top complaint theme first."
            ),
            "priority": "high",
        })
    pack_mentions = next((t["mentions"] for t in summary["themes"] if t["theme"] == "Packaging"), 0)
    if pack_mentions:
        recs.append({
            "title": "Improve packaging",
            "body": (
                f"{pack_mentions} reviews mention packaging. Add a secondary seal "
                "and check jar lids before dispatch."
            ),
            "priority": "high",
        })
    del_mentions = next((t["mentions"] for t in summary["themes"] if t["theme"] == "Delivery"), 0)
    if del_mentions:
        recs.append({
            "title": "Review delivery partner performance",
            "body": (
                f"{del_mentions} reviews mention delivery. Share packaging handling "
                "guidelines with your courier."
            ),
            "priority": "medium",
        })
    if summary["positive_count"] > summary["negative_count"]:
        recs.append({
            "title": "Showcase your best reviews",
            "body": (
                f"{summary['positive_count']} positive reviews vs "
                f"{summary['negative_count']} negative. Feature 4-5 star reviews "
                "on your storefront and product pages."
            ),
            "priority": "medium",
        })
    if summary["requested_products"]:
        recs.append({
            "title": "Customers are asking for more variety",
            "body": "Recent reviews mention additional pack sizes or new items. "
                    "Consider adding what they request.",
            "priority": "low",
        })

    # Optional Gemini polish — never required for correctness
    if gemini_service.is_configured():
        try:
            extra = gemini_service.generate_json(
                "Based on this review summary, suggest 2 short, concrete business "
                "improvements. Return JSON {\"items\":[{\"title\":\"...\",\"body\":\"...\"}]}.\n"
                f"Summary: { {k: summary[k] for k in ('total','average_rating','themes','complaints')} }",
                schema_hint={"type": "object",
                             "properties": {"items": {"type": "array", "items": {"type": "object"}}},
                             "required": ["items"]},
                temperature=0.6,
            )
            for it in (extra.get("items") or [])[:2]:
                if isinstance(it, dict) and it.get("title"):
                    cleaned, _ = gemini_service.screen_claims(it)
                    recs.append({
                        "title": str(cleaned.get("title"))[:160],
                        "body": str(cleaned.get("body") or "")[:600],
                        "priority": "medium",
                        "source": "ai",
                    })
        except (NotConfiguredError, Exception):
            pass

    return {"recommendations": recs, "summary": summary}


# ---------------------------------------------------------------------
# Step 5: AI campaign plan (Gemini) + persistence
# ---------------------------------------------------------------------
def plan_campaign(req):
    if not gemini_service.is_configured():
        raise NotConfiguredError(
            "Gemini API is not configured. Add GEMINI_API_KEY to backend/.env "
            "to enable the campaign planner."
        )

    prompt = "\n".join([
        "Create a marketing campaign plan for a small homemade-product business in India.",
        f"Product: {req.product_name or 'overall product range'}",
        f"Target audience: {req.target_audience or 'local homemade-product buyers'}",
        f"Objective: {req.objective}",
        f"Budget: ₹{req.budget:,.0f}",
        f"Duration: {req.duration_days} days",
        f"Primary channel: {req.channel}",
        f"Language: {req.language}",
        "",
        "Return JSON with keys:",
        "- campaign_name (max 12 words)",
        "- objective_restated",
        "- target_customers (string)",
        "- promotional_strategy (string, 2-3 sentences)",
        "- recommended_offers (array of 2-3 strings)",
        "- advertising_content (object: {headline, body, cta})",
        "- posting_schedule (array of {day_offset, channel, content_type, note}) sized to duration",
        "- budget_allocation (array of {channel, percent}) summing to 100",
        "- metrics_to_track (array of 4-6 strings)",
        "- expected_range_note (a sentence stating these are estimates, not guarantees)",
        "Never promise guaranteed results. Only use the budget given.",
    ])

    raw = gemini_service.generate_json(
        prompt,
        system_instruction="You are a pragmatic small-business marketing strategist. "
                           + gemini_service.SAFE_CLAIM_NOTE,
        temperature=0.75,
    )
    cleaned, flagged = gemini_service.screen_claims(raw)

    defaults = {
        "campaign_name": "New Campaign",
        "objective_restated": req.objective,
        "target_customers": req.target_audience or "Local buyers",
        "promotional_strategy": "",
        "recommended_offers": [],
        "advertising_content": {"headline": "", "body": "", "cta": "Order now"},
        "posting_schedule": [],
        "budget_allocation": [],
        "metrics_to_track": ["Reach", "Clicks", "Orders", "Revenue"],
        "expected_range_note": "These are estimates only and not guaranteed results.",
    }
    plan = gemini_service.enforce_schema(cleaned, defaults)

    # Enforce budget_allocation sums to 100 (normalise)
    alloc = plan.get("budget_allocation") or []
    total_pct = sum(float(a.get("percent", 0) or 0) for a in alloc if isinstance(a, dict))
    if alloc and abs(total_pct - 100) > 0.5 and total_pct > 0:
        for a in alloc:
            if isinstance(a, dict):
                a["percent"] = round(float(a.get("percent", 0) or 0) / total_pct * 100, 1)
    if not alloc:
        plan["budget_allocation"] = [
            {"channel": req.channel, "percent": 60},
            {"channel": "WhatsApp", "percent": 25},
            {"channel": "Organic posts", "percent": 15},
        ]

    if "guaranteed" not in plan["expected_range_note"].lower():
        plan["expected_range_note"] += " Results are estimates, not guarantees."

    return {"plan": plan, "flagged_claims_removed": len(flagged), "generated_by": "gemini"}
