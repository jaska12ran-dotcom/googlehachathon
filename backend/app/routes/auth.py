"""Authentication routes.

Registration and login are proxied through Flask using the Supabase Auth
REST API so the frontend never needs privileged keys. The resulting access
token is then used to authenticate all other API calls.
"""
import requests
from flask import Blueprint, current_app, g, request

from app.config import Config
from app.services import supabase_service as sb
from app.utils.errors import (
    APIError,
    NotConfiguredError,
    UnauthorizedError,
    ValidationError,
)
from app.utils.responses import success_response
from app.utils.security import get_current_user, require_auth
from app.utils.validators import ProfileIn, parse

bp = Blueprint("auth", __name__)


def _auth_url(path, query=""):
    return f"{Config.SUPABASE_URL.rstrip('/')}/auth/v1/{path}{query}"


def _headers(key):
    return {"apikey": key, "Content-Type": "application/json"}


def _require_supabase():
    if not Config.SUPABASE_URL or not Config.SUPABASE_ANON_KEY:
        raise NotConfiguredError(
            "Supabase is not configured. Set SUPABASE_URL and SUPABASE_ANON_KEY "
            "in backend/.env to enable authentication."
        )


def _map_auth_error(status, payload):
    msg = (payload or {}).get("error_description") or (payload or {}).get("msg") or ""
    msg = str(msg)
    if status == 400 and "already registered" in msg.lower():
        return APIError("An account with this email already exists", 409, "conflict")
    if status == 400 and "password" in msg.lower():
        return ValidationError(msg or "Password does not meet requirements")
    if status == 422:
        return ValidationError(msg or "Invalid registration details")
    if status == 400 and "invalid login" in msg.lower():
        return UnauthorizedError("Incorrect email or password")
    return APIError(msg or "Authentication failed", status, "auth_error")


@bp.post("/register")
def register():
    """Create a new business-owner account."""
    _require_supabase()
    body = request.get_json(silent=True) or {}
    email = str(body.get("email") or "").strip().lower()
    password = body.get("password") or ""
    full_name = str(body.get("full_name") or "").strip()

    if not email or "@" not in email:
        raise ValidationError("A valid email address is required")
    if len(password) < 8:
        raise ValidationError("Password must be at least 8 characters long")
    if not full_name:
        raise ValidationError("Your name is required")

    try:
        resp = requests.post(
            _auth_url("admin/users"),
            headers=_headers(Config.SUPABASE_SERVICE_ROLE_KEY or Config.SUPABASE_ANON_KEY),
            json={
                "email": email,
                "password": password,
                "email_confirm": True,
                "user_metadata": {"full_name": full_name},
            },
            timeout=30,
        )
    except requests.RequestException:
        raise APIError("Could not reach the authentication service", 502, "upstream_error")

    if resp.status_code in (400, 422):
        raise _map_auth_error(resp.status_code, resp.json())
    if resp.status_code >= 400:
        raise APIError("Registration failed", resp.status_code, "auth_error")

    user = resp.json()
    user_id = user.get("id")

    # Create profile row (service role bypasses RLS here, then locks down)
    try:
        sb.insert("profiles", {"id": user_id, "full_name": full_name})
    except Exception:
        current_app.logger.warning("Profile insert failed for %s", user_id)

    # Sign in immediately so the client gets a session
    session = _password_login(email, password)
    return success_response(
        {"user": {"id": user_id, "email": email, "full_name": full_name}, **session},
        message="Account created successfully",
        status_code=201,
    )


def _password_login(email, password):
    _require_supabase()
    try:
        resp = requests.post(
            _auth_url("token", "?grant_type=password"),
            headers=_headers(Config.SUPABASE_ANON_KEY),
            json={"email": email, "password": password},
            timeout=30,
        )
    except requests.RequestException:
        raise APIError("Could not reach the authentication service", 502, "upstream_error")

    if resp.status_code != 200:
        raise _map_auth_error(resp.status_code, resp.json())

    data = resp.json()
    return {
        "access_token": data.get("access_token"),
        "refresh_token": data.get("refresh_token"),
        "expires_in": data.get("expires_in"),
        "user": {
            "id": (data.get("user") or {}).get("id"),
            "email": (data.get("user") or {}).get("email"),
        },
    }


@bp.post("/login")
def login():
    body = request.get_json(silent=True) or {}
    email = str(body.get("email") or "").strip().lower()
    password = body.get("password") or ""
    if not email or not password:
        raise ValidationError("Email and password are required")
    session = _password_login(email, password)
    return success_response(session, message="Signed in successfully")


@bp.post("/refresh")
def refresh():
    _require_supabase()
    body = request.get_json(silent=True) or {}
    token = body.get("refresh_token")
    if not token:
        raise ValidationError("refresh_token is required")
    try:
        resp = requests.post(
            _auth_url("token", "?grant_type=refresh_token"),
            headers=_headers(Config.SUPABASE_ANON_KEY),
            json={"refresh_token": token},
            timeout=30,
        )
    except requests.RequestException:
        raise APIError("Could not reach the authentication service", 502, "upstream_error")
    if resp.status_code != 200:
        raise UnauthorizedError("Session expired, please sign in again")
    data = resp.json()
    return success_response(
        {
            "access_token": data.get("access_token"),
            "refresh_token": data.get("refresh_token"),
            "expires_in": data.get("expires_in"),
        }
    )


@bp.post("/logout")
@require_auth
def logout():
    """Best-effort server-side logout (client also clears local session)."""
    return success_response(message="Signed out")


@bp.get("/me")
@require_auth
def me():
    user = get_current_user()
    profile = sb.select_one("profiles", {"id": user["id"]})
    businesses = sb.select("businesses", filters={"owner_id": user["id"]})

    return success_response(
        {
            "user": {"id": user["id"], "email": user.get("email")},
            "profile": profile,
            "businesses": businesses,
        }
    )


@bp.post("/profile")
@require_auth
def upsert_profile():
    user = get_current_user()
    data = parse(ProfileIn, request.get_json(silent=True))

    existing = sb.select_one("profiles", {"id": user["id"]})
    payload = data.model_dump(exclude_none=True)
    payload["id"] = user["id"]

    if existing:
        row = sb.update("profiles", payload, {"id": user["id"]})
    else:
        row = sb.insert("profiles", payload)

    return success_response(row, message="Profile saved")
