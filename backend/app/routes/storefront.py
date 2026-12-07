"""Public storefront routes (customer-facing, no owner auth required).

Only published, available products are exposed, and cost fields are never
returned. Order lookup uses an order number + phone pair so customers can
track without an account.
"""
from flask import Blueprint, request

from app.services import supabase_service as sb
from app.utils.errors import NotFoundError, ValidationError
from app.utils.responses import paginated_response, success_response
from app.models import order_summary

bp = Blueprint("storefront", __name__)


@bp.get("/products")
def products():
    business_id = request.args.get("business_id")
    category = request.args.get("category")
    search = (request.args.get("q") or "").strip().lower()
    page = max(1, int(request.args.get("page", 1)))
    per_page = min(60, max(1, int(request.args.get("per_page", 24))))

    filters = {}
    if business_id:
        filters["business_id"] = business_id
    rows = sb.select(
        "storefront_products",
        filters=filters,
        order="created_at",
        ascending=False,
    )
    if category:
        rows = [r for r in rows if r.get("category_id") == category]
    if search:
        rows = [
            r for r in rows
            if search in (r.get("name") or "").lower()
            or search in (r.get("description") or "").lower()
            or search in (r.get("short_description") or "").lower()
        ]

    total = len(rows)
    start = (page - 1) * per_page
    return paginated_response(rows[start:start + per_page], total, page, per_page)


@bp.get("/products/<product_id>")
def product(product_id):
    row = sb.select_one("storefront_products", {"id": product_id})
    if not row:
        raise NotFoundError("Product not found")
    reviews = sb.select("storefront_reviews",
                        filters={"product_id": product_id},
                        order="created_at", ascending=False, limit=50)
    ratings = [int(r["rating"]) for r in reviews] or [0]
    return success_response({
        "product": row,
        "reviews": reviews,
        "average_rating": round(sum(ratings) / len(ratings), 2),
        "review_count": len(reviews),
    })


@bp.get("/business/<business_id>")
def business(business_id):
    biz = sb.select_one("businesses", {"id": business_id, "is_active": True})
    if not biz:
        raise NotFoundError("Store not found")
    # Public-safe subset only
    return success_response({
        "id": biz["id"],
        "name": biz.get("name"),
        "description": biz.get("description"),
        "category": biz.get("category"),
        "location": biz.get("location"),
        "logo_url": biz.get("logo_url"),
        "contact_number": biz.get("contact_number"),
        "social_instagram": biz.get("social_instagram"),
        "social_facebook": biz.get("social_facebook"),
        "social_whatsapp": biz.get("social_whatsapp"),
    })


@bp.get("/business/<business_id>/categories")
def categories(business_id):
    rows = sb.select("product_categories", filters={"business_id": business_id},
                     order="name")
    return success_response(rows)


@bp.get("/business/<business_id>/bundles")
def bundles(business_id):
    rows = sb.select(
        "product_bundles",
        filters={"business_id": business_id, "status": "Active"},
        order="created_at", ascending=False,
    )
    out = []
    for b in rows:
        items = sb.select("bundle_items", filters={"bundle_id": b["id"]})
        pids = [i["product_id"] for i in items]
        products = sb.select("storefront_products", filters={"id": pids}) if pids else []
        out.append({
            "id": b["id"],
            "name": b.get("name"),
            "description": b.get("description"),
            "bundle_type": b.get("bundle_type"),
            "original_price": b.get("original_price"),
            "bundle_price": b.get("bundle_price"),
            "discount_percent": b.get("discount_percent"),
            "items": products,
        })
    return success_response(out)


@bp.post("/reviews")
def add_review():
    """Public review submission (requires a verified order)."""
    body = request.get_json(silent=True) or {}
    product_id = body.get("product_id")
    order_number = (body.get("order_number") or "").strip()
    phone = "".join(ch for ch in (body.get("phone") or "") if ch.isdigit())
    rating = int(body.get("rating") or 0)
    comment = str(body.get("comment") or "").strip()
    title = str(body.get("title") or "").strip()

    if not product_id:
        raise ValidationError("product_id is required")
    if not (1 <= rating <= 5):
        raise ValidationError("rating must be between 1 and 5")
    if len(comment) < 3:
        raise ValidationError("Please write a short comment")

    order = None
    if order_number:
        order = sb.select_one("orders", {"order_number": order_number})
    if not order:
        raise ValidationError(
            "Enter a valid order number so we can verify your purchase"
        )
    if phone:
        order_phone = "".join(ch for ch in (order.get("delivery_phone") or "")
                              if ch.isdigit())
        if order_phone and order_phone != phone:
            raise ValidationError("Phone does not match this order")

    product = sb.select_one("products", {"id": product_id})
    if not product:
        raise NotFoundError("Product not found")

    # One review per order+product
    existing = sb.select_one("product_reviews", {
        "order_id": order["id"], "product_id": product_id
    })
    if existing:
        raise ValidationError("You have already reviewed this product for this order")

    row = sb.insert("product_reviews", {
        "business_id": product["business_id"],
        "product_id": product_id,
        "customer_id": order.get("customer_id"),
        "order_id": order["id"],
        "rating": rating,
        "title": title[:200] or None,
        "comment": comment[:4000],
        "status": "Approved",
        "is_verified_purchase": True,
    })
    return success_response(row, message="Thank you for your review!", status_code=201)


@bp.get("/track")
def track_order():
    """Order status lookup by order number + phone."""
    order_number = (request.args.get("order_number") or "").strip()
    phone = "".join(ch for ch in (request.args.get("phone") or "") if ch.isdigit())
    if not order_number:
        raise ValidationError("order_number is required")

    order = sb.select_one("orders", {"order_number": order_number})
    if not order:
        raise NotFoundError("No order found with that order number")

    if phone:
        order_phone = "".join(ch for ch in (order.get("delivery_phone") or "")
                              if ch.isdigit())
        if order_phone and order_phone != phone:
            raise NotFoundError("No order found matching those details")
    elif not phone:
        # Require at least the phone for privacy
        raise ValidationError("phone is required to look up an order")

    items = sb.select("order_items", filters={"order_id": order["id"]})
    return success_response(order_summary(order, items))
