"""Business profile routes (Step 1)."""
from flask import Blueprint, request

from app.models import serialize_business
from app.services import supabase_service as sb
from app.utils.errors import NotFoundError, ValidationError
from app.utils.responses import success_response
from app.utils.security import (
    fetch_business,
    get_current_user,
    get_service_client,
    require_auth,
    safe_filename,
    validate_image_bytes,
)
from app.utils.validators import BusinessIn, parse

bp = Blueprint("business", __name__)


@bp.get("")
@bp.get("/")
@require_auth
def list_businesses():
    user = get_current_user()
    rows = sb.select("businesses", filters={"owner_id": user["id"]})
    return success_response([serialize_business(b) for b in rows])


@bp.post("")
@bp.post("/")
@require_auth
def create_business():
    user = get_current_user()
    data = parse(BusinessIn, request.get_json(silent=True))
    payload = data.model_dump(exclude_none=True)
    payload["owner_id"] = user["id"]

    row = sb.insert("businesses", payload)
    if not row:
        raise ValidationError("Could not create the business profile")
    return success_response(serialize_business(row), message="Business created", status_code=201)


@bp.get("/<business_id>")
@require_auth
def get_business(business_id):
    business = fetch_business(business_id)
    return success_response(serialize_business(business))


@bp.put("/<business_id>")
@bp.patch("/<business_id>")
@require_auth
def update_business(business_id):
    user = get_current_user()
    fetch_business(business_id, user["id"])  # ownership check
    data = parse(BusinessIn, request.get_json(silent=True))
    payload = data.model_dump(exclude_none=True)
    if not payload:
        raise ValidationError("No fields to update")

    row = sb.update("businesses", payload, {"id": business_id})
    if not row:
        raise NotFoundError("Business not found")
    return success_response(serialize_business(row), message="Business updated")


@bp.delete("/<business_id>")
@require_auth
def delete_business(business_id):
    user = get_current_user()
    fetch_business(business_id, user["id"])
    sb.delete("businesses", {"id": business_id})
    return success_response(message="Business deleted")


@bp.post("/<business_id>/logo")
@require_auth
def upload_logo(business_id):
    """Upload a brand logo to Supabase Storage and store the public URL."""
    user = get_current_user()
    fetch_business(business_id, user["id"])

    if "file" not in request.files:
        raise ValidationError("Attach the logo as a 'file' field")
    file = request.files["file"]
    data = file.read()
    ext = validate_image_bytes(data, file.filename)

    filename = f"{business_id}/logo_{safe_filename(file.filename or 'logo')}"
    if not filename.lower().endswith(ext):
        filename = f"{business_id}/logo.{ext}"

    client = get_service_client()
    try:
        client.storage.from_("product-images").upload(
            filename, data, {"content-type": f"image/{ext}", "upsert": "true"}
        )
    except Exception as exc:
        # Bucket may not exist yet — surface a clear message
        raise ValidationError(
            "Could not upload to Supabase Storage. Create a public bucket named "
            f"'product-images' in your Supabase project. ({exc.__class__.__name__})"
        )

    public_url = client.storage.from_("product-images").get_public_url(filename)
    sb.update("businesses", {"logo_url": public_url}, {"id": business_id})
    return success_response({"logo_url": public_url}, message="Logo uploaded")
