"""Campaign routes (Step 5)."""
from flask import Blueprint, request

from app.services import recommendation_service, supabase_service as sb
from app.utils.errors import NotFoundError, ValidationError
from app.utils.responses import success_response
from app.utils.security import fetch_business, get_current_user, require_auth
from app.utils.validators import CampaignIn, CampaignPlanRequest, parse

bp = Blueprint("campaigns", __name__)

VALID_STATUSES = {"Draft", "Active", "Paused", "Completed", "Cancelled"}


@bp.get("")
@bp.get("/")
@require_auth
def list_campaigns():
    user = get_current_user()
    business_id = request.args.get("business_id")
    status = request.args.get("status")
    if not business_id:
        raise ValidationError("business_id is required")
    fetch_business(business_id, user["id"])

    filters = {"business_id": business_id}
    if status:
        filters["status"] = status
    rows = sb.select("campaigns", filters=filters, order="created_at", ascending=False)
    return success_response(rows)


@bp.post("")
@bp.post("/")
@require_auth
def create_campaign():
    user = get_current_user()
    data = parse(CampaignIn, request.get_json(silent=True))
    body = request.get_json(silent=True) or {}
    business_id = body.get("business_id")
    if not business_id:
        raise ValidationError("business_id is required")
    fetch_business(business_id, user["id"])

    payload = data.model_dump(mode="json", exclude_none=True)
    payload["business_id"] = business_id
    if payload.get("status") and payload["status"] not in VALID_STATUSES:
        raise ValidationError(f"status must be one of {sorted(VALID_STATUSES)}")

    row = sb.insert("campaigns", payload)
    return success_response(row, message="Campaign created", status_code=201)


@bp.post("/plan")
@require_auth
def ai_plan():
    """Step 5: Gemini-generated campaign plan (not yet saved)."""
    user = get_current_user()
    data = parse(CampaignPlanRequest, request.get_json(silent=True))
    fetch_business(data.business_id, user["id"])
    result = recommendation_service.plan_campaign(data)
    return success_response(result, message="Campaign plan generated")


@bp.get("/<campaign_id>")
@require_auth
def get_campaign(campaign_id):
    user = get_current_user()
    row = sb.select_one("campaigns", {"id": campaign_id})
    if not row:
        raise NotFoundError("Campaign not found")
    fetch_business(row["business_id"], user["id"])

    perf = sb.select("campaign_performance",
                     filters={"campaign_id": campaign_id}, order="date")
    return success_response({"campaign": row, "performance": perf})


@bp.put("/<campaign_id>")
@bp.patch("/<campaign_id>")
@require_auth
def update_campaign(campaign_id):
    user = get_current_user()
    row = sb.select_one("campaigns", {"id": campaign_id})
    if not row:
        raise NotFoundError("Campaign not found")
    fetch_business(row["business_id"], user["id"])

    data = parse(CampaignIn, request.get_json(silent=True))
    payload = data.model_dump(mode="json", exclude_none=True)
    if payload.get("status") and payload["status"] not in VALID_STATUSES:
        raise ValidationError(f"status must be one of {sorted(VALID_STATUSES)}")
    if not payload:
        raise ValidationError("No fields to update")

    updated = sb.update("campaigns", payload, {"id": campaign_id})
    return success_response(updated, message="Campaign updated")


@bp.post("/<campaign_id>/status")
@require_auth
def set_status(campaign_id):
    """Quick pause / resume / complete action."""
    user = get_current_user()
    row = sb.select_one("campaigns", {"id": campaign_id})
    if not row:
        raise NotFoundError("Campaign not found")
    fetch_business(row["business_id"], user["id"])

    body = request.get_json(silent=True) or {}
    status = body.get("status")
    if status not in VALID_STATUSES:
        raise ValidationError(f"status must be one of {sorted(VALID_STATUSES)}")
    updated = sb.update("campaigns", {"status": status}, {"id": campaign_id})
    return success_response(updated, message=f"Campaign {status.lower()}")


@bp.delete("/<campaign_id>")
@require_auth
def delete_campaign(campaign_id):
    user = get_current_user()
    row = sb.select_one("campaigns", {"id": campaign_id})
    if not row:
        raise NotFoundError("Campaign not found")
    fetch_business(row["business_id"], user["id"])
    sb.delete("campaigns", {"id": campaign_id})
    return success_response(message="Campaign deleted")


@bp.post("/<campaign_id>/performance")
@require_auth
def add_performance(campaign_id):
    user = get_current_user()
    row = sb.select_one("campaigns", {"id": campaign_id})
    if not row:
        raise NotFoundError("Campaign not found")
    fetch_business(row["business_id"], user["id"])

    body = request.get_json(silent=True) or {}
    payload = {
        "campaign_id": campaign_id,
        "business_id": row["business_id"],
        "date": body.get("date"),
        "impressions": int(body.get("impressions") or 0),
        "reach": int(body.get("reach") or 0),
        "clicks": int(body.get("clicks") or 0),
        "conversions": int(body.get("conversions") or 0),
        "revenue": float(body.get("revenue") or 0),
        "spend": float(body.get("spend") or 0),
    }
    if not payload["date"]:
        from datetime import date as _d
        payload["date"] = _d.today().isoformat()

    # Upsert on (campaign_id, date)
    existing = sb.select_one(
        "campaign_performance",
        {"campaign_id": campaign_id, "date": payload["date"]},
    )
    if existing:
        merged = {k: v for k, v in payload.items() if v is not None}
        row_out = sb.update("campaign_performance", merged, {"id": existing["id"]})
    else:
        row_out = sb.insert("campaign_performance", payload)
    return success_response(row_out, message="Performance recorded", status_code=201)


@bp.get("/<campaign_id>/calendar")
@require_auth
def campaign_calendar(campaign_id):
    """Campaign calendar combining schedule + performance dates."""
    user = get_current_user()
    row = sb.select_one("campaigns", {"id": campaign_id})
    if not row:
        raise NotFoundError("Campaign not found")
    fetch_business(row["business_id"], user["id"])

    schedule = row.get("schedule") or {}
    posts = schedule.get("posts") or schedule.get("posting_schedule") or []
    perf = sb.select("campaign_performance",
                     filters={"campaign_id": campaign_id}, order="date")

    entries = []
    for p in posts if isinstance(posts, list) else []:
        if isinstance(p, dict):
            entries.append({
                "date": p.get("date") or p.get("day_offset"),
                "channel": p.get("channel"),
                "type": p.get("type") or p.get("content_type"),
                "note": p.get("note"),
                "kind": "planned",
            })
    for p in perf:
        entries.append({
            "date": p.get("date"),
            "conversions": p.get("conversions"),
            "revenue": p.get("revenue"),
            "spend": p.get("spend"),
            "kind": "actual",
        })

    return success_response({
        "campaign": row,
        "entries": entries,
        "start_date": row.get("start_date"),
        "end_date": row.get("end_date"),
    })
