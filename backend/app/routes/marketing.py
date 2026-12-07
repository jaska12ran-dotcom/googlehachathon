"""AI marketing routes (Steps 3, 4, 10)."""
from flask import Blueprint, request

from app.services import marketing_service, supabase_service as sb
from app.utils.errors import NotFoundError, ValidationError
from app.utils.responses import success_response
from app.utils.security import fetch_business, get_current_user, require_auth
from app.utils.validators import (
    AIContentRequest,
    PosterRequest,
    parse,
)

bp = Blueprint("marketing", __name__)


# -------------------------------------------------- Step 3: selling assistant
@bp.post("/generate")
@require_auth
def generate_content():
    """Generate full product marketing copy with Gemini."""
    user = get_current_user()
    data = parse(AIContentRequest, request.get_json(silent=True))
    fetch_business(data.business_id, user["id"])

    result = marketing_service.generate_product_content(data)
    return success_response(result, message="Content generated")


@bp.post("/save")
@require_auth
def save_content():
    """Persist generated (or hand-edited) content."""
    user = get_current_user()
    body = request.get_json(silent=True) or {}
    business_id = body.get("business_id")
    if not business_id:
        raise ValidationError("business_id is required")
    fetch_business(business_id, user["id"])

    content = body.get("content")
    if not isinstance(content, dict) or not content:
        raise ValidationError("content must be a non-empty object")

    payload = {
        "business_id": business_id,
        "product_id": body.get("product_id"),
        "content_type": body.get("content_type", "full"),
        "tone": body.get("tone"),
        "title": str(content.get("title") or body.get("title") or "Untitled")[:300],
        "content": content,
        "source": body.get("source", "ai"),
        "is_approved": bool(body.get("is_approved", False)),
    }
    row = sb.insert("marketing_contents", payload)
    return success_response(row, message="Content saved", status_code=201)


@bp.get("/saved")
@require_auth
def list_saved():
    user = get_current_user()
    business_id = request.args.get("business_id")
    if not business_id:
        raise ValidationError("business_id is required")
    fetch_business(business_id, user["id"])

    product_id = request.args.get("product_id")
    filters = {"business_id": business_id}
    if product_id:
        filters["product_id"] = product_id
    rows = sb.select("marketing_contents", filters=filters,
                     order="created_at", ascending=False, limit=100)
    return success_response(rows)


@bp.delete("/saved/<content_id>")
@require_auth
def delete_saved(content_id):
    user = get_current_user()
    row = sb.select_one("marketing_contents", {"id": content_id})
    if not row:
        raise NotFoundError("Saved content not found")
    fetch_business(row["business_id"], user["id"])
    sb.delete("marketing_contents", {"id": content_id})
    return success_response(message="Content deleted")


# ------------------------------------------------------- Step 4: poster studio
@bp.post("/poster")
@require_auth
def poster_concept():
    """Generate editable poster copy and layout direction.

    The browser composites the owner's real photo onto the layout, so the
    original product appearance is preserved and no fake product image is shown.
    """
    user = get_current_user()
    data = parse(PosterRequest, request.get_json(silent=True))
    fetch_business(data.business_id, user["id"])
    result = marketing_service.generate_poster_concept(data)
    return success_response(result, message="Poster concept generated")


# --------------------------------------------------- Step 10: share assistant
@bp.post("/share")
@require_auth
def share_message():
    user = get_current_user()
    body = request.get_json(silent=True) or {}
    business_id = body.get("business_id")
    if not business_id:
        raise ValidationError("business_id is required")
    fetch_business(business_id, user["id"])

    from pydantic import BaseModel, Field
    from typing import Optional

    class ShareReq(BaseModel):
        share_kind: str
        product_name: Optional[str] = None
        context: Optional[str] = None
        language: Optional[str] = Field(default="English")
        tone: Optional[str] = Field(default="friendly")
        business_name: Optional[str] = None

    data = parse(ShareReq, body)
    if not data.business_name:
        biz = fetch_business(business_id, user["id"])
        data.business_name = biz.get("name")

    result = marketing_service.generate_share_message(data)
    return success_response(result, message="Message generated")


@bp.post("/whatsapp-link")
@require_auth
def whatsapp_link():
    body = request.get_json(silent=True) or {}
    phone = body.get("phone")
    message = body.get("message") or ""
    url = marketing_service.wa_click_to_chat(phone, message)
    return success_response({"url": url})
