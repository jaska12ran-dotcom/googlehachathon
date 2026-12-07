"""Customer routes: profiles, segmentation (Step 7), reviews (Step 11)."""
from flask import Blueprint, request

from app.services import recommendation_service, supabase_service as sb
from app.utils.errors import NotFoundError, ValidationError
from app.utils.responses import paginated_response, success_response
from app.utils.security import fetch_business, get_current_user, require_auth
from app.utils.validators import CustomerIn, ReviewAnalysisRequest, ReviewIn, parse

bp = Blueprint("customers", __name__)


# ------------------------------------------------------------- Customer CRUD
@bp.get("")
@bp.get("/")
@require_auth
def list_customers():
    user = get_current_user()
    business_id = request.args.get("business_id")
    search = (request.args.get("q") or "").strip().lower()
    page = max(1, int(request.args.get("page", 1)))
    per_page = min(100, max(1, int(request.args.get("per_page", 50))))
    if not business_id:
        raise ValidationError("business_id is required")
    fetch_business(business_id, user["id"])

    rows = sb.select("customers", filters={"business_id": business_id},
                     order="total_spent", ascending=False)
    if search:
        rows = [
            c for c in rows
            if search in (c.get("name") or "").lower()
            or search in (c.get("email") or "").lower()
            or search in (c.get("phone") or "").lower()
        ]
    total = len(rows)
    start = (page - 1) * per_page
    return paginated_response(rows[start:start + per_page], total, page, per_page)


@bp.post("")
@bp.post("/")
@require_auth
def create_customer():
    user = get_current_user()
    data = parse(CustomerIn, request.get_json(silent=True))
    body = request.get_json(silent=True) or {}
    business_id = body.get("business_id")
    if not business_id:
        raise ValidationError("business_id is required")
    fetch_business(business_id, user["id"])

    payload = data.model_dump(exclude_none=True)
    payload["business_id"] = business_id
    row = sb.insert("customers", payload)
    return success_response(row, message="Customer added", status_code=201)


@bp.get("/<customer_id>")
@require_auth
def get_customer(customer_id):
    user = get_current_user()
    row = sb.select_one("customers", {"id": customer_id})
    if not row:
        raise NotFoundError("Customer not found")
    fetch_business(row["business_id"], user["id"])

    orders = sb.select("orders", filters={"customer_id": customer_id},
                       order="placed_at", ascending=False, limit=50)
    loyalty = sb.select("loyalty_transactions", filters={"customer_id": customer_id},
                        order="created_at", ascending=False, limit=50)
    referrals = sb.select("referrals", filters={
        "referrer_customer_id": customer_id
    }, order="created_at", ascending=False)
    return success_response({
        "customer": row,
        "orders": orders,
        "loyalty_transactions": loyalty,
        "referrals": referrals,
    })


@bp.put("/<customer_id>")
@bp.patch("/<customer_id>")
@require_auth
def update_customer(customer_id):
    user = get_current_user()
    row = sb.select_one("customers", {"id": customer_id})
    if not row:
        raise NotFoundError("Customer not found")
    fetch_business(row["business_id"], user["id"])

    data = parse(CustomerIn, request.get_json(silent=True))
    payload = data.model_dump(exclude_none=True)
    if not payload:
        raise ValidationError("No fields to update")
    updated = sb.update("customers", payload, {"id": customer_id})
    return success_response(updated, message="Customer updated")


@bp.delete("/<customer_id>")
@require_auth
def delete_customer(customer_id):
    user = get_current_user()
    row = sb.select_one("customers", {"id": customer_id})
    if not row:
        raise NotFoundError("Customer not found")
    fetch_business(row["business_id"], user["id"])
    sb.delete("customers", {"id": customer_id})
    return success_response(message="Customer deleted")


# -------------------------------------------------------- Step 7: segmentation
@bp.get("/segments")
@require_auth
def list_segments():
    user = get_current_user()
    business_id = request.args.get("business_id")
    if not business_id:
        raise ValidationError("business_id is required")
    fetch_business(business_id, user["id"])

    live = recommendation_service.compute_segments(business_id)

    # Persist computed segments so owners can edit/annotate them
    try:
        for seg in live["segments"]:
            existing = sb.select_one(
                "customer_segments",
                {"business_id": business_id, "segment_type": seg["segment_type"]},
            )
            payload = {
                "business_id": business_id,
                "name": seg["name"],
                "description": seg["description"],
                "segment_type": seg["segment_type"],
                "customer_ids": seg["customer_ids"],
                "customer_count": seg["customer_count"],
                "suggestions": seg["suggestion"],
                "ai_generated": False,
            }
            if existing:
                sb.update("customer_segments", payload, {"id": existing["id"]})
            else:
                sb.insert("customer_segments", payload)
    except Exception:
        pass  # persistence is best-effort; live computation still returned

    return success_response(live)


@bp.post("/segments")
@require_auth
def compute_segments():
    user = get_current_user()
    body = request.get_json(silent=True) or {}
    business_id = body.get("business_id")
    if not business_id:
        raise ValidationError("business_id is required")
    fetch_business(business_id, user["id"])
    return success_response(recommendation_service.compute_segments(business_id))


# ------------------------------------------------------------- Step 11: reviews
@bp.post("/reviews")
@require_auth
def add_review():
    user = get_current_user()
    data = parse(ReviewIn, request.get_json(silent=True))
    body = request.get_json(silent=True) or {}
    business_id = body.get("business_id")
    if not business_id:
        raise ValidationError("business_id is required")
    fetch_business(business_id, user["id"])

    product = sb.select_one("products", {"id": data.product_id})
    if not product or product["business_id"] != business_id:
        raise ValidationError("Invalid product for this business")

    payload = data.model_dump(exclude_none=True)
    payload["business_id"] = business_id
    payload["status"] = "Approved"  # owner-entered reviews are trusted
    row = sb.insert("product_reviews", payload)
    return success_response(row, message="Review added", status_code=201)


@bp.get("/reviews")
@require_auth
def list_reviews():
    user = get_current_user()
    business_id = request.args.get("business_id")
    status = request.args.get("status")
    product_id = request.args.get("product_id")
    if not business_id:
        raise ValidationError("business_id is required")
    fetch_business(business_id, user["id"])

    filters = {"business_id": business_id}
    if status:
        filters["status"] = status
    if product_id:
        filters["product_id"] = product_id
    rows = sb.select("product_reviews", filters=filters,
                     order="created_at", ascending=False, limit=200)
    return success_response(rows)


@bp.patch("/reviews/<review_id>")
@require_auth
def moderate_review(review_id):
    user = get_current_user()
    row = sb.select_one("product_reviews", {"id": review_id})
    if not row:
        raise NotFoundError("Review not found")
    fetch_business(row["business_id"], user["id"])

    body = request.get_json(silent=True) or {}
    status = body.get("status")
    if status not in ("Pending", "Approved", "Rejected"):
        raise ValidationError("status must be Pending, Approved or Rejected")
    updated = sb.update("product_reviews", {"status": status}, {"id": review_id})
    return success_response(updated, message="Review updated")


@bp.delete("/reviews/<review_id>")
@require_auth
def delete_review(review_id):
    user = get_current_user()
    row = sb.select_one("product_reviews", {"id": review_id})
    if not row:
        raise NotFoundError("Review not found")
    fetch_business(row["business_id"], user["id"])
    sb.delete("product_reviews", {"id": review_id})
    return success_response(message="Review deleted")


@bp.post("/reviews/analyze")
@require_auth
def analyze_reviews():
    user = get_current_user()
    data = parse(ReviewAnalysisRequest, request.get_json(silent=True))
    fetch_business(data.business_id, user["id"])
    result = recommendation_service.review_recommendations(
        data.business_id, data.product_id
    )
    return success_response(result)
