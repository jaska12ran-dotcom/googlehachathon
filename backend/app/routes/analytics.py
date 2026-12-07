"""Sales & demand analytics routes (Step 12)."""
from flask import Blueprint, request

from app.services import analytics_service, supabase_service as sb
from app.utils.errors import ValidationError
from app.utils.responses import success_response
from app.utils.security import fetch_business, get_current_user, require_auth

bp = Blueprint("analytics", __name__)


def _resolve_business(user):
    business_id = request.args.get("business_id") or (
        (request.get_json(silent=True) or {}).get("business_id")
    )
    if not business_id:
        businesses = sb.select("businesses", filters={"owner_id": user["id"]}, select="id")
        if not businesses:
            raise ValidationError(
                "Create a business profile first — analytics need your sales data."
            )
        business_id = businesses[0]["id"]
    else:
        fetch_business(business_id, user["id"])
    return business_id


@bp.get("/dashboard")
@require_auth
def dashboard():
    user = get_current_user()
    business_id = _resolve_business(user)
    days = int(request.args.get("days", 90))
    data = analytics_service.compute_dashboard(business_id, days=days)
    return success_response(data)


@bp.get("/insights")
@require_auth
def insights():
    """AI-style insights computed strictly from real rows."""
    user = get_current_user()
    business_id = _resolve_business(user)
    return success_response(analytics_service.generate_insights(business_id))


@bp.get("/monthly")
@require_auth
def monthly():
    user = get_current_user()
    business_id = _resolve_business(user)
    data = analytics_service.compute_dashboard(business_id)
    return success_response(data["monthly_sales"])


@bp.get("/inventory")
@require_auth
def inventory():
    user = get_current_user()
    business_id = _resolve_business(user)
    data = analytics_service.compute_dashboard(business_id)
    return success_response({
        "low_stock": data["low_stock"],
        "out_of_stock": data["out_of_stock"],
    })


@bp.get("/campaign-performance")
@require_auth
def campaign_performance():
    user = get_current_user()
    business_id = _resolve_business(user)

    campaigns = sb.select("campaigns", filters={"business_id": business_id})
    perf = sb.select("campaign_performance", filters={"business_id": business_id},
                     order="date")

    by_campaign = {}
    for p in perf:
        cid = p.get("campaign_id")
        agg = by_campaign.setdefault(cid, {
            "impressions": 0, "reach": 0, "clicks": 0,
            "conversions": 0, "revenue": 0.0, "spend": 0.0,
        })
        agg["impressions"] += int(p.get("impressions") or 0)
        agg["reach"] += int(p.get("reach") or 0)
        agg["clicks"] += int(p.get("clicks") or 0)
        agg["conversions"] += int(p.get("conversions") or 0)
        agg["revenue"] += float(p.get("revenue") or 0)
        agg["spend"] += float(p.get("spend") or 0)

    rows = []
    for c in campaigns:
        agg = by_campaign.get(c["id"], {})
        ctr = round((agg.get("clicks", 0) / agg["impressions"]) * 100, 2) \
            if agg.get("impressions") else 0.0
        roas = round(agg.get("revenue", 0) / agg["spend"], 2) \
            if agg.get("spend") else 0.0
        rows.append({
            "id": c["id"],
            "name": c.get("name"),
            "status": c.get("status"),
            "channel": c.get("channel"),
            "budget": c.get("budget"),
            **agg,
            "ctr_percent": ctr,
            "roas": roas,
        })

    return success_response(rows)


@bp.get("/customer-growth")
@require_auth
def customer_growth():
    user = get_current_user()
    business_id = _resolve_business(user)
    data = analytics_service.compute_dashboard(business_id)
    return success_response(data["customer_growth"])
