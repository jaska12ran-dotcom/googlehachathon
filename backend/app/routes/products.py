"""Product management routes (Step 2)."""
from flask import Blueprint, request

from app.models import serialize_product
from app.services import supabase_service as sb
from app.utils.errors import NotFoundError, ValidationError
from app.utils.responses import paginated_response, success_response
from app.utils.security import (
    fetch_business,
    get_current_user,
    get_service_client,
    require_auth,
    safe_filename,
    validate_image_bytes,
)
from app.utils.validators import CategoryIn, ProductIn, parse

bp = Blueprint("products", __name__)


# ---------------------------------------------------------------- Categories
@bp.get("/categories")
@require_auth
def list_categories():
    user = get_current_user()
    business_id = request.args.get("business_id")
    if business_id:
        fetch_business(business_id, user["id"])
        rows = sb.select("product_categories", filters={"business_id": business_id},
                         order="name")
    else:
        # All categories across the owner's businesses
        businesses = sb.select("businesses", filters={"owner_id": user["id"]}, select="id")
        ids = [b["id"] for b in businesses]
        rows = sb.select("product_categories", filters={"business_id": ids},
                         order="name") if ids else []
    return success_response(rows)


@bp.post("/categories")
@require_auth
def create_category():
    user = get_current_user()
    data = parse(CategoryIn, request.get_json(silent=True))
    body = request.get_json(silent=True) or {}
    business_id = body.get("business_id")
    if not business_id:
        raise ValidationError("business_id is required")
    fetch_business(business_id, user["id"])

    existing = sb.select_one(
        "product_categories",
        {"business_id": business_id, "name": data.name},
    )
    if existing:
        raise ValidationError("A category with this name already exists")

    row = sb.insert("product_categories",
                    {"business_id": business_id, "name": data.name,
                     "description": data.description})
    return success_response(row, message="Category created", status_code=201)


@bp.delete("/categories/<category_id>")
@require_auth
def delete_category(category_id):
    user = get_current_user()
    row = sb.select_one("product_categories", {"id": category_id})
    if not row:
        raise NotFoundError("Category not found")
    fetch_business(row["business_id"], user["id"])
    sb.delete("product_categories", {"id": category_id})
    return success_response(message="Category deleted")


# ---------------------------------------------------------------- Products
@bp.get("")
@bp.get("/")
@require_auth
def list_products():
    user = get_current_user()
    business_id = request.args.get("business_id")
    search = (request.args.get("q") or "").strip()
    category_id = request.args.get("category_id")
    low_stock_only = request.args.get("low_stock") == "1"
    page = max(1, int(request.args.get("page", 1)))
    per_page = min(100, max(1, int(request.args.get("per_page", 50))))

    if not business_id:
        businesses = sb.select("businesses", filters={"owner_id": user["id"]}, select="id")
        ids = [b["id"] for b in businesses]
        if not ids:
            return paginated_response([], 0, page, per_page)
        filters = {"business_id": ids}
    else:
        fetch_business(business_id, user["id"])
        filters = {"business_id": business_id}

    if category_id:
        filters["category_id"] = category_id

    rows = sb.select("products", filters=filters, order="created_at", ascending=False)

    if search:
        needle = search.lower()
        rows = [
            p for p in rows
            if needle in (p.get("name") or "").lower()
            or needle in (p.get("description") or "").lower()
            or needle in (p.get("short_description") or "").lower()
        ]

    serialized = [serialize_product(p) for p in rows]
    if low_stock_only:
        serialized = [p for p in serialized if p["low_stock"] or p["out_of_stock"]]

    total = len(serialized)
    start = (page - 1) * per_page
    page_rows = serialized[start:start + per_page]

    low_count = sum(1 for p in serialized if p["low_stock"])
    out_count = sum(1 for p in serialized if p["out_of_stock"])

    return paginated_response(
        page_rows, total, page, per_page,
        extra={"low_stock_count": low_count, "out_of_stock_count": out_count},
    )


@bp.post("")
@bp.post("/")
@require_auth
def create_product():
    user = get_current_user()
    data = parse(ProductIn, request.get_json(silent=True))
    body = request.get_json(silent=True) or {}
    business_id = body.get("business_id")
    if not business_id:
        raise ValidationError("business_id is required")
    fetch_business(business_id, user["id"])

    if data.category_id:
        cat = sb.select_one("product_categories", {"id": data.category_id})
        if not cat or cat["business_id"] != business_id:
            raise ValidationError("Invalid category for this business")

    payload = data.model_dump(mode="json")
    payload["business_id"] = business_id
    row = sb.insert("products", payload)
    if not row:
        raise ValidationError("Could not create the product")

    # Record opening stock
    if int(payload.get("stock") or 0) > 0:
        sb.insert("inventory_transactions", {
            "business_id": business_id,
            "product_id": row["id"],
            "change": int(payload["stock"]),
            "type": "restock",
            "stock_after": int(payload["stock"]),
            "notes": "Opening stock",
        })

    return success_response(serialize_product(row), message="Product created", status_code=201)


@bp.get("/<product_id>")
@require_auth
def get_product(product_id):
    user = get_current_user()
    row = sb.select_one("products", {"id": product_id})
    if not row:
        raise NotFoundError("Product not found")
    fetch_business(row["business_id"], user["id"])
    return success_response(serialize_product(row))


@bp.put("/<product_id>")
@bp.patch("/<product_id>")
@require_auth
def update_product(product_id):
    user = get_current_user()
    row = sb.select_one("products", {"id": product_id})
    if not row:
        raise NotFoundError("Product not found")
    fetch_business(row["business_id"], user["id"])

    data = parse(ProductIn, request.get_json(silent=True))
    payload = data.model_dump(mode="json", exclude_none=True)
    if not payload:
        raise ValidationError("No fields to update")

    old_stock = int(row.get("stock") or 0)
    updated = sb.update("products", payload, {"id": product_id})
    if not updated:
        raise NotFoundError("Product not found")

    new_stock = int(updated.get("stock") or old_stock)
    if new_stock != old_stock:
        sb.insert("inventory_transactions", {
            "business_id": row["business_id"],
            "product_id": product_id,
            "change": new_stock - old_stock,
            "type": "adjustment",
            "stock_after": new_stock,
            "notes": "Manual stock update",
        })

    return success_response(serialize_product(updated), message="Product updated")


@bp.delete("/<product_id>")
@require_auth
def delete_product(product_id):
    user = get_current_user()
    row = sb.select_one("products", {"id": product_id})
    if not row:
        raise NotFoundError("Product not found")
    fetch_business(row["business_id"], user["id"])
    sb.delete("products", {"id": product_id})
    return success_response(message="Product deleted")


@bp.post("/<product_id>/image")
@require_auth
def upload_image(product_id):
    user = get_current_user()
    row = sb.select_one("products", {"id": product_id})
    if not row:
        raise NotFoundError("Product not found")
    fetch_business(row["business_id"], user["id"])

    if "file" not in request.files:
        raise ValidationError("Attach the image as a 'file' field")
    file = request.files["file"]
    data = file.read()
    ext = validate_image_bytes(data, file.filename)

    filename = f"{row['business_id']}/{product_id}_{safe_filename(file.filename or 'image')}"
    if not filename.lower().endswith(f".{ext}"):
        filename = f"{row['business_id']}/{product_id}.{ext}"

    client = get_service_client()
    try:
        client.storage.from_("product-images").upload(
            filename, data, {"content-type": f"image/{ext}", "upsert": "true"}
        )
    except Exception as exc:
        raise ValidationError(
            "Could not upload to Supabase Storage. Create a public bucket named "
            f"'product-images' first. ({exc.__class__.__name__})"
        )

    public_url = client.storage.from_("product-images").get_public_url(filename)
    updated = sb.update(
        "products",
        {"image_url": public_url},
        {"id": product_id},
    )
    return success_response(
        {"image_url": public_url, "product": serialize_product(updated)},
        message="Image uploaded",
    )


@bp.get("/alerts/low-stock")
@require_auth
def low_stock_alerts():
    user = get_current_user()
    businesses = sb.select("businesses", filters={"owner_id": user["id"]}, select="id")
    ids = [b["id"] for b in businesses]
    if not ids:
        return success_response({"low_stock": [], "out_of_stock": []})
    rows = sb.select("products", filters={"business_id": ids})
    products = [serialize_product(p) for p in rows]
    return success_response({
        "low_stock": [p for p in products if p["low_stock"]],
        "out_of_stock": [p for p in products if p["out_of_stock"]],
    })


@bp.get("/analytics/popular")
@require_auth
def popular_products():
    """Most popular products by actual units sold."""
    from app.services.analytics_service import compute_dashboard

    user = get_current_user()
    business_id = request.args.get("business_id")
    if not business_id:
        businesses = sb.select("businesses", filters={"owner_id": user["id"]}, select="id")
        if not businesses:
            return success_response([])
        business_id = businesses[0]["id"]
    else:
        fetch_business(business_id, user["id"])

    data = compute_dashboard(business_id)
    return success_response(data["best_sellers"])
