"""Recommendation routes: bundles (6), pricing (13), festivals (14),
competitor intelligence (15) and stored AI recommendations."""
from datetime import date

from flask import Blueprint, request

from app.services import (
    gemini_service,
    pricing_service,
    recommendation_service,
    supabase_service as sb,
)
from app.utils.errors import NotFoundError, ValidationError
from app.utils.responses import success_response
from app.utils.security import fetch_business, get_current_user, require_auth
from app.utils.validators import (
    BundleRequest,
    CompetitorRequest,
    FestivalRequest,
    PricingRequest,
    parse,
)

bp = Blueprint("recommendations", __name__)


# ------------------------------------------------- Stored AI recommendations
@bp.get("")
@bp.get("/")
@require_auth
def list_recommendations():
    user = get_current_user()
    business_id = request.args.get("business_id")
    if not business_id:
        raise ValidationError("business_id is required")
    fetch_business(business_id, user["id"])
    rows = sb.select("ai_recommendations", filters={"business_id": business_id},
                     order="created_at", ascending=False, limit=100)
    # Loyalty rules are stored in the same table but are not recommendations
    rows = [r for r in rows if r.get("type") != "loyalty_rules"]
    return success_response(rows)


@bp.patch("/<reco_id>")
@require_auth
def update_recommendation(reco_id):
    user = get_current_user()
    row = sb.select_one("ai_recommendations", {"id": reco_id})
    if not row:
        raise NotFoundError("Recommendation not found")
    fetch_business(row["business_id"], user["id"])
    status = (request.get_json(silent=True) or {}).get("status")
    if status not in ("new", "accepted", "dismissed"):
        raise ValidationError("status must be new, accepted or dismissed")
    updated = sb.update("ai_recommendations", {"status": status}, {"id": reco_id})
    return success_response(updated, message="Recommendation updated")


# ------------------------------------------------------------------ Step 6
@bp.post("/bundles")
@require_auth
def bundles():
    user = get_current_user()
    data = parse(BundleRequest, request.get_json(silent=True))
    fetch_business(data.business_id, user["id"])
    result = recommendation_service.generate_bundles(
        data.business_id,
        bundle_type=data.bundle_type,
        max_discount_percent=data.max_discount_percent,
    )
    return success_response(result)


@bp.post("/bundles/save")
@require_auth
def save_bundle():
    user = get_current_user()
    body = request.get_json(silent=True) or {}
    business_id = body.get("business_id")
    if not business_id:
        raise ValidationError("business_id is required")
    fetch_business(business_id, user["id"])

    product_ids = body.get("product_ids") or []
    if len(product_ids) < 2:
        raise ValidationError("A bundle needs at least two products")

    # Recompute verified maths server-side — never trust client totals
    products = sb.select("products", filters={"id": product_ids})
    if len(products) != len(product_ids):
        raise ValidationError("One or more products no longer exist")

    original = round(sum(float(p["price"]) for p in products), 2)
    cost = round(sum(
        float(p.get("production_cost") or 0) + float(p.get("packaging_cost") or 0)
        for p in products
    ), 2)

    requested_price = float(body.get("bundle_price") or 0)
    bundle_price = requested_price if requested_price > 0 else original
    if bundle_price <= 0:
        raise ValidationError("bundle_price must be greater than zero")

    profit = round(bundle_price - cost, 2)
    if profit <= 0:
        raise ValidationError(
            f"This bundle would lose money. Cost is ₹{cost:,.2f}; a bundle price "
            f"of ₹{bundle_price:,.2f} leaves ₹{profit:,.2f} profit.",
            details={"total_cost": cost, "requested_price": bundle_price},
        )

    payload = {
        "business_id": business_id,
        "name": str(body.get("name") or "Custom bundle")[:200],
        "description": str(body.get("description") or "")[:2000],
        "bundle_type": body.get("bundle_type"),
        "original_price": original,
        "bundle_price": round(bundle_price, 2),
        "total_cost": cost,
        "discount_percent": round(((original - bundle_price) / original) * 100, 2)
        if original else 0,
        "estimated_profit": profit,
        "profit_margin_percent": round((profit / bundle_price) * 100, 2),
        "status": body.get("status", "Approved"),
        "ai_generated": bool(body.get("ai_generated", False)),
    }
    bundle = sb.insert("product_bundles", payload)
    if not bundle:
        raise ValidationError("Could not save the bundle")

    for pid in product_ids:
        sb.insert("bundle_items", {
            "bundle_id": bundle["id"],
            "product_id": pid,
            "quantity": 1,
        })

    return success_response(bundle, message="Bundle saved", status_code=201)


@bp.get("/bundles")
@require_auth
def list_bundles():
    user = get_current_user()
    business_id = request.args.get("business_id")
    if not business_id:
        raise ValidationError("business_id is required")
    fetch_business(business_id, user["id"])
    rows = sb.select("product_bundles", filters={"business_id": business_id},
                     order="created_at", ascending=False)

    out = []
    for b in rows:
        items = sb.select("bundle_items", filters={"bundle_id": b["id"]})
        pids = [i["product_id"] for i in items]
        products = sb.select("products", filters={"id": pids}) if pids else []
        out.append({**b, "items": products})
    return success_response(out)


@bp.patch("/bundles/<bundle_id>")
@bp.put("/bundles/<bundle_id>")
@require_auth
def update_bundle(bundle_id):
    user = get_current_user()
    bundle = sb.select_one("product_bundles", {"id": bundle_id})
    if not bundle:
        raise NotFoundError("Bundle not found")
    fetch_business(bundle["business_id"], user["id"])

    body = request.get_json(silent=True) or {}
    allowed = {"name", "description", "status"}
    payload = {k: v for k, v in body.items() if k in allowed}
    if not payload:
        raise ValidationError("No updatable fields provided")
    updated = sb.update("product_bundles", payload, {"id": bundle_id})
    return success_response(updated, message="Bundle updated")


@bp.delete("/bundles/<bundle_id>")
@require_auth
def delete_bundle(bundle_id):
    user = get_current_user()
    bundle = sb.select_one("product_bundles", {"id": bundle_id})
    if not bundle:
        raise NotFoundError("Bundle not found")
    fetch_business(bundle["business_id"], user["id"])
    sb.delete("product_bundles", {"id": bundle_id})
    return success_response(message="Bundle deleted")


# ------------------------------------------------------------------ Step 13
@bp.post("/pricing")
@require_auth
def pricing():
    data = parse(PricingRequest, request.get_json(silent=True))
    return success_response(pricing_service.calculate(data))


# ------------------------------------------------------------------ Step 14
FESTIVALS_2026 = [
    {"name": "Makar Sankranti / Pongal", "date": "2026-01-14", "region": "All India",
     "days": 3, "themes": ["Til-gul gifts", "Sweet boxes", "Harvest specials"]},
    {"name": "Vasant Panchami", "date": "2026-02-03", "region": "North India",
     "days": 2, "themes": ["Yellow-themed gift packs"]},
    {"name": "Maha Shivratri", "date": "2026-02-15", "region": "All India",
     "days": 2, "themes": ["Fasting snacks", "Dry-fruit sweets"]},
    {"name": "Holi", "date": "2026-03-04", "region": "All India",
     "days": 4, "themes": ["Gujiya", "Thandai mixes", "Snack hampers"]},
    {"name": "Ugadi", "date": "2026-03-20", "region": "South India",
     "days": 3, "themes": ["Ugadi pachadi ingredients", "Festival sweets"]},
    {"name": "Ramadan begins", "date": "2026-02-18", "region": "All India",
     "days": 30, "themes": ["Iftar snack boxes", "Date & dry-fruit combos"]},
    {"name": "Eid al-Fitr", "date": "2026-03-20", "region": "All India",
     "days": 4, "themes": ["Sheer khurma kits", "Gift boxes"]},
    {"name": "Akshaya Tritiya", "date": "2026-04-20", "region": "All India",
     "days": 2, "themes": ["Premium gift boxes"]},
    {"name": "Buddha Purnima", "date": "2026-05-01", "region": "All India",
     "days": 1, "themes": ["Light sweets"]},
    {"name": "Raksha Bandhan", "date": "2026-08-27", "region": "All India",
     "days": 4, "themes": ["Sister-brother gift combos", "Sweet boxes"]},
    {"name": "Independence Day", "date": "2026-08-15", "region": "All India",
     "days": 2, "themes": ["Tricolour themed snacks"]},
    {"name": "Ganesh Chaturthi", "date": "2026-08-27", "region": "West India",
     "days": 5, "themes": ["Modak", "Prasad boxes"]},
    {"name": "Onam", "date": "2026-08-26", "region": "Kerala",
     "days": 5, "themes": ["Sadya ingredients", "Banana chips"]},
    {"name": "Navratri begins", "date": "2026-09-21", "region": "All India",
     "days": 9, "themes": ["Fasting food range", "Garba night snacks"]},
    {"name": "Dussehra", "date": "2026-10-01", "region": "All India",
     "days": 3, "themes": ["Festive gift hampers"]},
    {"name": "Diwali", "date": "2026-10-20", "region": "All India",
     "days": 7, "themes": ["Sweets boxes", "Dry-fruit hampers", "Gift combos",
                           "Family snack packs"]},
    {"name": "Chhath Puja", "date": "2026-10-26", "region": "Bihar / UP",
     "days": 3, "themes": ["Thekua", "Fruit offerings"]},
    {"name": "Christmas", "date": "2026-12-25", "region": "All India",
     "days": 5, "themes": ["Plum cakes", "Gift jars", "Cookie boxes"]},
]


@bp.get("/festivals")
@require_auth
def festivals():
    user = get_current_user()
    business_id = request.args.get("business_id")
    year = int(request.args.get("year") or date.today().year)
    if business_id:
        fetch_business(business_id, user["id"])

    items = [f for f in FESTIVALS_2026 if f["date"].startswith(str(year))]
    # Owner's own important dates
    own = []
    if business_id:
        rows = sb.select(
            "ai_recommendations",
            filters={"business_id": business_id, "type": "business_date"},
        )
        own = [r for r in rows]

    today = date.today().isoformat()
    for f in items:
        f["days_until"] = _days_until(f["date"], today)
        f["is_upcoming"] = f["days_until"] >= 0
        f["source"] = "built_in"

    return success_response({
        "year": year,
        "festivals": sorted(items, key=lambda x: x["date"]),
        "custom_dates": [
            {"id": r["id"], "name": r.get("title"), "date": (r.get("data") or {}).get("date"),
             "notes": r.get("body"), "source": "owner"}
            for r in own
        ],
    })


def _days_until(target, today):
    from datetime import datetime as _dt

    try:
        d1 = _dt.strptime(today, "%Y-%m-%d").date()
        d2 = _dt.strptime(target, "%Y-%m-%d").date()
        return (d2 - d1).days
    except ValueError:
        return 0


class CustomDateIn:
    pass


@bp.post("/festivals")
@require_auth
def add_custom_date():
    user = get_current_user()
    body = request.get_json(silent=True) or {}
    business_id = body.get("business_id")
    if not business_id:
        raise ValidationError("business_id is required")
    fetch_business(business_id, user["id"])

    name = str(body.get("name") or "").strip()
    dt = str(body.get("date") or "").strip()
    if not name or not dt:
        raise ValidationError("Both name and date are required")
    try:
        date.fromisoformat(dt)
    except ValueError:
        raise ValidationError("date must be in YYYY-MM-DD format")

    row = sb.insert("ai_recommendations", {
        "business_id": business_id,
        "type": "business_date",
        "title": name[:200],
        "body": str(body.get("notes") or "")[:1000],
        "data": {"date": dt},
        "priority": "low",
        "status": "accepted",
    })
    return success_response(row, message="Date added", status_code=201)


@bp.delete("/festivals/<date_id>")
@require_auth
def delete_custom_date(date_id):
    user = get_current_user()
    row = sb.select_one("ai_recommendations", {"id": date_id})
    if not row:
        raise NotFoundError("Date not found")
    fetch_business(row["business_id"], user["id"])
    sb.delete("ai_recommendations", {"id": date_id})
    return success_response(message="Date deleted")


@bp.post("/festivals/plan")
@require_auth
def festival_plan():
    """AI campaign suggestions for a chosen festival."""
    user = get_current_user()
    body = request.get_json(silent=True) or {}
    business_id = body.get("business_id")
    if not business_id:
        raise ValidationError("business_id is required")
    business = fetch_business(business_id, user["id"])

    festival = str(body.get("festival") or "").strip()
    if not festival:
        raise ValidationError("festival is required")

    if not gemini_service.is_configured():
        # Deterministic fallback so the feature still works without a key
        match = next((f for f in FESTIVALS_2026 if f["name"].lower() == festival.lower()), None)
        themes = match["themes"] if match else ["Festive gift packs"]
        return success_response({
            "generated_by": "rules",
            "note": "Gemini is not configured — showing a rule-based plan. "
                    "Add GEMINI_API_KEY for a tailored AI plan.",
            "plan": {
                "campaign_name": f"{festival} special — {business.get('name')}",
                "theme": themes[0],
                "recommended_products": themes,
                "posting_schedule": [
                    {"when": "T-14 days", "action": "Teaser post announcing your festive range"},
                    {"when": "T-7 days", "action": "Product showcase with offer details"},
                    {"when": "T-3 days", "action": "WhatsApp broadcast to past customers"},
                    {"when": "Festival day", "action": "Last-chance reminder with countdown"},
                ],
                "offer_ideas": [
                    "Bundle 2-3 items into a festive gift box",
                    "Free delivery above a threshold",
                    "Extra loyalty points on festive orders",
                ],
            },
        })

    from app.services import gemini_service as gs

    products = sb.select("products",
                         filters={"business_id": business_id, "is_available": True},
                         select="name,price", limit=20)
    plan = gs.generate_json(
        "Create a festive marketing plan for a small homemade-product business.\n"
        f"Business: {business.get('name')} ({business.get('category') or 'homemade products'})\n"
        f"Festival: {festival}\n"
        f"Available products: {', '.join(p['name'] for p in products) or 'assorted range'}\n"
        "Return JSON keys: campaign_name, theme, recommended_products (array), "
        "posting_schedule (array of {when, action}), offer_ideas (array), "
        "content_ideas (array of 3), budget_tip (string). "
        "Never promise guaranteed sales results.",
        system_instruction="You are an Indian festive-marketing strategist for small brands. "
                           + gs.SAFE_CLAIM_NOTE,
        temperature=0.8,
    )
    cleaned, _ = gs.screen_claims(plan)
    return success_response({"generated_by": "gemini", "plan": cleaned})


# ------------------------------------------------------------------ Step 15
@bp.post("/competitor-analysis")
@require_auth
def competitor_analysis():
    """SWOT-style analysis from owner-supplied competitor data only.

    We never fetch private competitor data and never invent competitor facts —
    the AI only analyses what the owner typed in.
    """
    user = get_current_user()
    data = parse(CompetitorRequest, request.get_json(silent=True))
    business = fetch_business(data.business_id, user["id"])

    competitors = [c.model_dump() for c in data.competitors]
    products = sb.select("products", filters={"business_id": data.business_id},
                         select="name,price,short_description")
    own_prices = [float(p.get("price") or 0) for p in products if p.get("price")]

    # Deterministic baseline so the result never depends solely on AI
    comp_prices = [c["price"] for c in competitors if c.get("price")]
    baseline = {
        "own_avg_price": round(sum(own_prices) / len(own_prices), 2) if own_prices else 0,
        "competitor_avg_price": round(sum(comp_prices) / len(comp_prices), 2)
        if comp_prices else 0,
        "competitor_count": len(competitors),
    }
    if baseline["own_avg_price"] and baseline["competitor_avg_price"]:
        diff = baseline["own_avg_price"] - baseline["competitor_avg_price"]
        baseline["price_position"] = (
            "above market" if diff > 0 else "below market" if diff < 0 else "at market"
        )
        baseline["price_gap"] = round(diff, 2)

    fallback_swot = {
        "strengths": [
            "Homemade, small-batch production with direct customer contact",
            f"{len(products)} products listed with transparent pricing",
        ],
        "weaknesses": [
            "Limited marketing budget compared with established brands",
            "Single-owner operations may constrain fulfilment capacity",
        ],
        "opportunities": [
            "Festive gifting and combo bundles",
            "WhatsApp and Instagram community building",
        ],
        "threats": [
            "Price competition from larger packaged brands",
            "Platform fee and delivery cost pressure",
        ],
        "note": "Based on your supplied information only. No private competitor "
                "data is accessed and nothing is invented about competitors.",
    }

    if not gemini_service.is_configured():
        return success_response({
            "generated_by": "rules",
            "baseline": baseline,
            "swot": fallback_swot,
            "note": "Gemini is not configured — showing a rule-based SWOT. "
                    "Add GEMINI_API_KEY for an analysis of your competitor notes.",
        })

    from app.services import gemini_service as gs

    raw = gs.generate_json(
        "You are a small-business strategy consultant. Produce a SWOT analysis "
        "using ONLY the information given. Do not invent competitor facts, "
        "prices, reviews or market share that were not provided.\n"
        f"Business: {business.get('name')} — {business.get('description') or ''}\n"
        f"Category: {business.get('category') or 'homemade products'}\n"
        f"Our products: " + "; ".join(
            f"{p['name']} @ ₹{p['price']}" for p in products[:15]
        ) + "\n"
        "Competitor information supplied by the owner:\n"
        + "\n".join(
            f"- {c.get('name')} | category={c.get('category')} | price={c.get('price')} "
            f"| offers={c.get('offers')} | description={c.get('description')} "
            f"| reviews={c.get('reviews')}"
            for c in competitors
        )
        + "\nReturn JSON: strengths, weaknesses, opportunities, threats (each an "
          "array of 3-4 short strings), plus positioning_advice (string) and "
          "recommended_actions (array of 3). Base every point on the supplied text.",
        system_instruction="You analyse only the data you are given. "
                           + gs.SAFE_CLAIM_NOTE,
        temperature=0.6,
    )
    cleaned, _ = gs.screen_claims(raw)
    cleaned.setdefault("note", fallback_swot["note"])

    return success_response({
        "generated_by": "gemini",
        "baseline": baseline,
        "swot": cleaned,
    })
