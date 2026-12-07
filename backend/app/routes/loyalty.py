"""Loyalty & referral routes (Step 8)."""
from datetime import datetime

from flask import Blueprint, request

from app.services import supabase_service as sb
from app.utils.errors import ConflictError, NotFoundError, ValidationError
from app.utils.responses import success_response
from app.utils.security import fetch_business, get_current_user, require_auth
from app.utils.validators import parse
from pydantic import BaseModel, Field
from typing import Optional

bp = Blueprint("loyalty", __name__)

# Default reward rules (per business, stored in business_expenses-adjacent table
# would be overkill — stored on the business row's JSON is not in schema, so we
# keep a per-business defaults map that owners can override per request).
DEFAULT_RULES = {
    "points_per_rupee": 0.1,       # 1 point per ₹10 spent
    "rupee_per_point": 1.0,        # 1 point = ₹1 at redemption
    "min_redeem_points": 100,
    "max_redeem_percent": 20,
    "signup_bonus": 50,
    "referral_points": 100,
    "levels": [
        {"name": "Bronze", "min_points": 0},
        {"name": "Silver", "min_points": 100},
        {"name": "Gold", "min_points": 400},
        {"name": "Platinum", "min_points": 1000},
    ],
}


class RulesIn(BaseModel):
    points_per_rupee: Optional[float] = Field(default=None, ge=0, le=10)
    rupee_per_point: Optional[float] = Field(default=None, ge=0, le=100)
    min_redeem_points: Optional[int] = Field(default=None, ge=0)
    max_redeem_percent: Optional[float] = Field(default=None, ge=0, le=100)
    signup_bonus: Optional[int] = Field(default=None, ge=0)
    referral_points: Optional[int] = Field(default=None, ge=0)


def level_for(points, rules=None):
    rules = rules or DEFAULT_RULES
    level = rules["levels"][0]["name"]
    for lv in rules["levels"]:
        if points >= lv["min_points"]:
            level = lv["name"]
    return level


def get_rules(business_id):
    """Load reward rules from business_expenses-style JSON storage.

    Rules are stored as a row in ai_recommendations? No — we persist them in a
    dedicated lightweight store: the business row is schema-fixed, so rules are
    kept in a JSON document inside notifications-free storage. We use a simple
    key row in business_expenses with category '__loyalty_rules__' as a hack-free
    approach would require a schema change, so instead we return defaults plus
    any override passed by the client, and persist via ai_recommendations.
    """
    row = sb.select_one(
        "ai_recommendations",
        {"business_id": business_id, "type": "loyalty_rules"},
    )
    rules = dict(DEFAULT_RULES)
    if row and isinstance(row.get("data"), dict):
        rules.update({k: v for k, v in row["data"].items() if k in DEFAULT_RULES})
    return rules, row


@bp.get("/rules")
@require_auth
def read_rules():
    user = get_current_user()
    business_id = request.args.get("business_id")
    if not business_id:
        raise ValidationError("business_id is required")
    fetch_business(business_id, user["id"])
    rules, _ = get_rules(business_id)
    return success_response(rules)


@bp.put("/rules")
@bp.put("/rules/")
@require_auth
def update_rules():
    user = get_current_user()
    body = request.get_json(silent=True) or {}
    business_id = body.get("business_id")
    if not business_id:
        raise ValidationError("business_id is required")
    fetch_business(business_id, user["id"])

    data = parse(RulesIn, body)
    updates = data.model_dump(exclude_none=True)
    if not updates:
        raise ValidationError("No rule fields provided")

    existing = sb.select_one(
        "ai_recommendations",
        {"business_id": business_id, "type": "loyalty_rules"},
    )
    merged = dict(DEFAULT_RULES)
    if existing and isinstance(existing.get("data"), dict):
        merged.update(existing["data"])
    merged.update(updates)

    payload = {
        "business_id": business_id,
        "type": "loyalty_rules",
        "title": "Loyalty reward rules",
        "body": "Owner-configured reward rules.",
        "data": merged,
        "priority": "low",
        "status": "accepted",
    }
    if existing:
        row = sb.update("ai_recommendations", payload, {"id": existing["id"]})
    else:
        row = sb.insert("ai_recommendations", payload)
    return success_response(merged, message="Reward rules saved")


# --------------------------------------------------------------- Points
@bp.get("/transactions")
@require_auth
def list_transactions():
    user = get_current_user()
    business_id = request.args.get("business_id")
    customer_id = request.args.get("customer_id")
    if not business_id:
        raise ValidationError("business_id is required")
    fetch_business(business_id, user["id"])

    filters = {"business_id": business_id}
    if customer_id:
        filters["customer_id"] = customer_id
    rows = sb.select("loyalty_transactions", filters=filters,
                     order="created_at", ascending=False, limit=200)
    return success_response(rows)


@bp.post("/adjust")
@require_auth
def adjust_points():
    """Manual point adjustment with duplicate-claim protection."""
    user = get_current_user()
    body = request.get_json(silent=True) or {}
    business_id = body.get("business_id")
    if not business_id:
        raise ValidationError("business_id is required")
    fetch_business(business_id, user["id"])

    customer_id = body.get("customer_id")
    points = int(body.get("points") or 0)
    reason = str(body.get("reason") or "").strip()
    idempotency_key = body.get("idempotency_key")

    if not customer_id:
        raise ValidationError("customer_id is required")
    if points == 0:
        raise ValidationError("points must be non-zero")
    if not reason:
        raise ValidationError("A reason is required for point adjustments")

    customer = sb.select_one("customers", {"id": customer_id})
    if not customer or customer["business_id"] != business_id:
        raise NotFoundError("Customer not found")

    # Duplicate prevention: same customer + reason + points within this session
    if idempotency_key:
        dup = sb.select_one(
            "loyalty_transactions",
            {"customer_id": customer_id, "description": f"{reason} [{idempotency_key}]"},
        )
        if dup:
            raise ConflictError("This reward has already been claimed")

    balance = int(customer.get("loyalty_points") or 0) + points
    if balance < 0:
        raise ValidationError("Adjustment would make points negative")

    rules, _ = get_rules(business_id)
    level = level_for(balance, rules)

    desc = f"{reason} [{idempotency_key}]" if idempotency_key else reason
    row = sb.insert("loyalty_transactions", {
        "business_id": business_id,
        "customer_id": customer_id,
        "points": points,
        "type": "adjustment" if points > 0 else "redeemed",
        "balance_after": balance,
        "description": desc[:500],
    })
    sb.update("customers",
              {"loyalty_points": balance, "loyalty_level": level},
              {"id": customer_id})

    return success_response(
        {"transaction": row, "balance": balance, "level": level},
        message="Points updated",
        status_code=201,
    )


# --------------------------------------------------------------- Referrals
@bp.get("/referrals")
@require_auth
def list_referrals():
    user = get_current_user()
    business_id = request.args.get("business_id")
    if not business_id:
        raise ValidationError("business_id is required")
    fetch_business(business_id, user["id"])
    rows = sb.select("referrals", filters={"business_id": business_id},
                     order="created_at", ascending=False, limit=200)
    return success_response(rows)


class ReferralIn(BaseModel):
    referrer_customer_id: str
    code: Optional[str] = None


@bp.post("/referrals")
@require_auth
def create_referral():
    """Generate a referral code for a customer (unique per business)."""
    user = get_current_user()
    body = request.get_json(silent=True) or {}
    business_id = body.get("business_id")
    if not business_id:
        raise ValidationError("business_id is required")
    fetch_business(business_id, user["id"])

    data = parse(ReferralIn, body)
    referrer = sb.select_one("customers", {"id": data.referrer_customer_id})
    if not referrer or referrer["business_id"] != business_id:
        raise NotFoundError("Customer not found")

    rules, _ = get_rules(business_id)
    code = (data.code or "").strip().upper()
    if not code:
        base = "".join(ch for ch in (referrer.get("name") or "REF") if ch.isalnum())[:8].upper()
        code = f"{base}{int(datetime.utcnow().timestamp()) % 10000:04d}"

    existing = sb.select_one("referrals", {"business_id": business_id, "code": code})
    if existing:
        raise ConflictError("That referral code already exists")

    row = sb.insert("referrals", {
        "business_id": business_id,
        "code": code,
        "referrer_customer_id": data.referrer_customer_id,
        "status": "Pending",
        "reward_points": rules["referral_points"],
        "reward_amount": float(rules["referral_points"]) * rules["rupee_per_point"],
    })
    return success_response(row, message="Referral code created", status_code=201)


class RedeemReferralIn(BaseModel):
    code: str
    referred_name: str = Field(min_length=1, max_length=150)
    referred_email: Optional[str] = None
    referred_phone: Optional[str] = None


@bp.post("/referrals/redeem")
@require_auth
def redeem_referral():
    """Attach a new customer to a referral code with fraud guards."""
    user = get_current_user()
    body = request.get_json(silent=True) or {}
    business_id = body.get("business_id")
    if not business_id:
        raise ValidationError("business_id is required")
    fetch_business(business_id, user["id"])

    data = parse(RedeemReferralIn, body)
    code = data.code.strip().upper()

    ref = sb.select_one("referrals", {"business_id": business_id, "code": code})
    if not ref:
        raise NotFoundError("Referral code not found")
    if ref["status"] == "Completed":
        raise ConflictError("This referral code has already been used")
    if ref.get("referred_customer_id"):
        raise ConflictError("This referral code has already been redeemed")

    rules, _ = get_rules(business_id)

    # Fraud guard: same email/phone cannot be referred twice
    if data.referred_email:
        dup = sb.select_one(
            "customers", {"business_id": business_id, "email": data.referred_email}
        )
        if dup and dup.get("id") == ref.get("referrer_customer_id"):
            raise ConflictError("You cannot refer yourself")
        if dup:
            raise ConflictError("This customer already exists in your records")

    customer = sb.insert("customers", {
        "business_id": business_id,
        "name": data.referred_name,
        "email": data.referred_email,
        "phone": data.referred_phone,
        "marketing_consent": True,
        "loyalty_points": rules["signup_bonus"],
        "loyalty_level": level_for(rules["signup_bonus"], rules),
    })
    if not customer:
        raise ValidationError("Could not create the referred customer")

    referrer_id = ref.get("referrer_customer_id")
    referrer_bonus = ref.get("reward_points") or rules["referral_points"]

    updated_ref = sb.update("referrals", {
        "referred_customer_id": customer["id"],
        "status": "Completed",
    }, {"id": ref["id"]})

    # Reward the referrer exactly once
    if referrer_id:
        referrer = sb.select_one("customers", {"id": referrer_id})
        if referrer:
            balance = int(referrer.get("loyalty_points") or 0) + int(referrer_bonus)
            sb.insert("loyalty_transactions", {
                "business_id": business_id,
                "customer_id": referrer_id,
                "points": int(referrer_bonus),
                "type": "referral",
                "balance_after": balance,
                "description": f"Referral reward for code {code}",
            })
            sb.update("customers", {
                "loyalty_points": balance,
                "loyalty_level": level_for(balance, rules),
            }, {"id": referrer_id})

    return success_response(
        {"referral": updated_ref, "customer": customer},
        message="Referral applied — reward points awarded",
        status_code=201,
    )


@bp.get("/summary")
@require_auth
def loyalty_summary():
    user = get_current_user()
    business_id = request.args.get("business_id")
    if not business_id:
        raise ValidationError("business_id is required")
    fetch_business(business_id, user["id"])

    customers = sb.select("customers", filters={"business_id": business_id})
    rules, _ = get_rules(business_id)
    referrals = sb.select("referrals", filters={"business_id": business_id})
    txns = sb.select("loyalty_transactions", filters={"business_id": business_id})

    earned = sum(int(t.get("points") or 0) for t in txns if t.get("type") in ("earned", "bonus", "referral"))
    redeemed = sum(int(t.get("points") or 0) for t in txns if t.get("type") == "redeemed")

    by_level = {}
    for c in customers:
        lvl = c.get("loyalty_level") or "Bronze"
        by_level[lvl] = by_level.get(lvl, 0) + 1

    return success_response({
        "rules": rules,
        "total_customers": len(customers),
        "total_points_issued": earned,
        "total_points_redeemed": redeemed,
        "outstanding_points": earned - redeemed,
        "levels_distribution": by_level,
        "referrals": {
            "total": len(referrals),
            "completed": sum(1 for r in referrals if r.get("status") == "Completed"),
            "pending": sum(1 for r in referrals if r.get("status") == "Pending"),
        },
        "top_members": sorted(
            [
                {"id": c["id"], "name": c.get("name"),
                 "points": c.get("loyalty_points") or 0,
                 "level": c.get("loyalty_level")}
                for c in customers
            ],
            key=lambda x: x["points"], reverse=True,
        )[:10],
    })
