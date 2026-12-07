"""Authentication, authorization and file-upload security helpers."""
import base64
import binascii
import functools
import re
import time

import jwt
import requests
from flask import g, request

from app.config import Config
from app.utils.errors import (
    ForbiddenError,
    NotFoundError,
    UnauthorizedError,
    ValidationError,
)

_SUPABASE_AUTH_URL = None


def _auth_base_url():
    global _SUPABASE_AUTH_URL
    if _SUPABASE_AUTH_URL is None:
        _SUPABASE_AUTH_URL = Config.SUPABASE_URL.rstrip("/") + "/auth/v1"
    return _SUPABASE_AUTH_URL


def extract_token():
    auth = request.headers.get("Authorization", "")
    if auth.startswith("Bearer "):
        return auth[7:].strip()
    return None


def decode_jwt(token):
    """Verify a Supabase access token.

    Uses the project JWT secret when configured (offline, fast), otherwise
    falls back to the Supabase Auth /user endpoint.
    """
    if Config.SUPABASE_JWT_SECRET:
        try:
            payload = jwt.decode(
                token,
                Config.SUPABASE_JWT_SECRET,
                algorithms=["HS256"],
                audience="authenticated",
                options={"verify_exp": True},
            )
            return payload
        except jwt.ExpiredSignatureError:
            raise UnauthorizedError("Session expired, please sign in again")
        except jwt.InvalidTokenError:
            raise UnauthorizedError("Invalid authentication token")

    try:
        resp = requests.get(
            f"{_auth_base_url()}/user",
            headers={
                "apikey": Config.SUPABASE_ANON_KEY,
                "Authorization": f"Bearer {token}",
            },
            timeout=15,
        )
    except requests.RequestException:
        raise UnauthorizedError("Could not verify authentication token")

    if resp.status_code != 200:
        raise UnauthorizedError("Invalid or expired session")

    user = resp.json().get("user") or resp.json()
    if not user or not user.get("id"):
        raise UnauthorizedError("Invalid session")
    return {"sub": user["id"], "email": user.get("email"), "user": user}


def get_current_user():
    """Resolve the authenticated user onto flask.g.user."""
    if getattr(g, "user", None) is not None:
        return g.user

    token = extract_token()
    if not token:
        raise UnauthorizedError()

    payload = decode_jwt(token)
    user_id = payload.get("sub") or payload.get("user_id")
    if not user_id:
        raise UnauthorizedError("Invalid authentication token")

    g.user = {
        "id": user_id,
        "email": payload.get("email") or (payload.get("user") or {}).get("email"),
        "raw": payload,
    }
    return g.user


def require_auth(fn):
    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        get_current_user()
        return fn(*args, **kwargs)

    return wrapper


def get_service_client():
    """Return the Supabase service-role client."""
    from app.services.supabase_service import get_client

    return get_client()


def get_user_client():
    """Return a Supabase client scoped to the caller's access token."""
    from app.services.supabase_service import get_client_for_user

    return get_client_for_user(extract_token())


def fetch_business(business_id, user_id=None, client=None):
    """Load a business and assert the caller owns it."""
    user = user_id or get_current_user()["id"]
    sb = client or get_service_client()

    resp = (
        sb.table("businesses")
        .select("*")
        .eq("id", business_id)
        .eq("owner_id", user)
        .limit(1)
        .execute()
    )
    if not resp.data:
        raise NotFoundError("Business not found or you do not have access")
    return resp.data[0]


def get_request_json():
    data = request.get_json(silent=True)
    if data is None or not isinstance(data, dict):
        raise ValidationError("A JSON request body is required")
    return data


IMAGE_MAGIC = {
    "jpeg": b"\xff\xd8\xff",
    "png": b"\x89PNG\r\n\x1a\n",
    "gif": b"GIF8",
    "webp": None,  # checked separately
    "bmp": b"BM",
}


def validate_image_bytes(data, filename=""):
    """Validate an uploaded image by magic bytes, not just extension."""
    if not data:
        raise ValidationError("No file provided")
    if len(data) > Config.MAX_CONTENT_LENGTH:
        raise ValidationError("File exceeds the 6 MB limit")

    ext = (filename.rsplit(".", 1)[-1] if "." in filename else "").lower()
    if ext and ext not in Config.ALLOWED_IMAGE_EXTENSIONS:
        raise ValidationError(
            f"Unsupported file type. Allowed: {', '.join(sorted(Config.ALLOWED_IMAGE_EXTENSIONS))}"
        )

    if data[:3] == b"\xff\xd8\xff":
        return "jpeg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if data[:4] == b"GIF8":
        return "gif"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    if data[:2] == b"BM":
        return "bmp"

    raise ValidationError("File does not appear to be a valid image")


def safe_filename(filename):
    """Sanitize an uploaded filename."""
    name = re.sub(r"[^\w.\-]", "_", filename or "image")
    name = re.sub(r"_+", "_", name).strip("._")
    return name[:100] or "image"


def data_uri_to_bytes(data_uri):
    """Decode a base64 data URI (used by the poster studio)."""
    try:
        if "," not in data_uri:
            return base64.b64decode(data_uri)
        header, b64 = data_uri.split(",", 1)
        if "base64" not in header:
            raise ValueError("not base64")
        return base64.b64decode(b64)
    except (binascii.Error, ValueError):
        raise ValidationError("Invalid base64 image data")


def now_ts():
    return int(time.time())
