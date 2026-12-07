"""Order management routes (Step 9).

Checkout validates stock server-side, computes totals from stored prices,
records inventory movement and awards loyalty points exactly once.
"""
from datetime import date, datetime

from flask import Blueprint, request

from app.models import order_summary
from app.services import supabase_service as sb
from app.utils.errors import ConflictError, NotFoundError, ValidationError
from app.utils.responses import paginated_response, success_response
from app.utils.security import fetch_business, get_current_user, require_auth
from app.utils.validators import OrderIn, parse

bp = Blueprint("orders", __name__)

VALID_STATUSES = ["Pending", "Confirmed", "Preparing", "Shipped", "Delivered", "Cancelled"]
CANCELLED = "Cancelled"


def _rules_for(business_id):
    from app.routes.loyalty import get_rules

    return get_rules(business_id)[0]


def _points_for(amount, rules):
    return int(float(amount) * float(rules.get("points_per_rupee", 0.1)))


# ------------------------------------------------------------------ Cart
# The cart lives client-side; checkout posts the final item list. These
# endpoints let the client validate prices/stock before placing an order.
@bp.post("/quote")
@require_auth
def quote():
    """Compute a server-side price quote for a cart (no side effects)."""
    user = get_current_user()
    data = parse(OrderIn, request.get_json(silent=True))
    fetch_business(data.business_id, user["id"])

    subtotal, lines, errors = _price_items(data.business_id, data.items, data.redeem_points)
    if errors:
        raise ValidationError("Some items could not be priced", details=errors)

    rules = _rules_for(data.business_id)
    discount = _redeem_discount(data.redeem_points, rules, subtotal)
    delivery_fee = 40.0 if subtotal < 500 else 0.0
    total = round(subtotal - discount + delivery_fee, 2)

    return success_response({
        "lines": lines,
        "subtotal": round(subtotal, 2),
        "discount": round(discount, 2),
        "delivery_fee": delivery_fee,
        "total": total,
        "points_to_earn": _points_for(total, rules),
        "max_redeemable_points": _max_redeemable(subtotal, rules),
    })


def _price_items(business_id, items, redeem_points=0):
    errors = []
    lines = []
    subtotal = 0.0
    for it in items:
        product = sb.select_one("products", {"id": it.product_id})
        if not product or product.get("business_id") != business_id:
            errors.append({"product_id": it.product_id, "message": "Product not found"})
            continue
        if not product.get("is_available"):
            errors.append({"product_id": it.product_id,
                           "message": f"{product['name']} is currently unavailable"})
            continue
        stock = int(product.get("stock") or 0)
        if stock < it.quantity:
            errors.append({
                "product_id": it.product_id,
                "message": f"Only {stock} left of {product['name']}",
            })
            continue
        price = float(product.get("price") or 0)
        line_total = round(price * it.quantity, 2)
        cost = (
            float(product.get("production_cost") or 0)
            + float(product.get("packaging_cost") or 0)
        )
        lines.append({
            "product_id": product["id"],
            "product_name": product["name"],
            "quantity": it.quantity,
            "unit_price": price,
            "unit_cost": round(cost, 2),
            "line_total": line_total,
            "stock": stock,
        })
        subtotal += line_total
    return round(subtotal, 2), lines, errors


def _max_redeemable(subtotal, rules):
    cap = subtotal * (float(rules.get("max_redeem_percent", 20)) / 100.0)
    return int(min(cap // max(rules.get("rupee_per_point", 1.0), 0.01),
                   10 ** 6))


def _redeem_discount(points, rules, subtotal):
    points = int(points or 0)
    if points <= 0:
        return 0.0
    min_pts = int(rules.get("min_redeem_points", 100))
    if points < min_pts:
        return 0.0
    value = points * float(rules.get("rupee_per_point", 1.0))
    cap = subtotal * (float(rules.get("max_redeem_percent", 20)) / 100.0)
    return round(min(value, cap), 2)


# ------------------------------------------------------------------ Checkout
@bp.post("")
@bp.post("/")
@require_auth
def create_order():
    """Owner or storefront checkout. Creates the order in one pass."""
    user = get_current_user()
    data = parse(OrderIn, request.get_json(silent=True))
    fetch_business(data.business_id, user["id"])

    subtotal, lines, errors = _price_items(data.business_id, data.items, data.redeem_points)
    if errors:
        raise ValidationError("Order could not be placed", details=errors)
    if not lines:
        raise ValidationError("The cart is empty")

    rules = _rules_for(data.business_id)

    # Resolve or create the customer
    customer_id = None
    if data.customer_email:
        customer_id = (sb.select_one(
            "customers",
            {"business_id": data.business_id, "email": data.customer_email},
        ) or {}).get("id")

    existing_points = 0
    if customer_id:
        cust = sb.select_one("customers", {"id": customer_id})
        existing_points = int(cust.get("loyalty_points") or 0) if cust else 0

    redeem_points = min(int(data.redeem_points or 0), existing_points)
    discount = _redeem_discount(redeem_points, rules, subtotal)
    delivery_fee = 40.0 if subtotal < 500 else 0.0
    total = round(subtotal - discount + delivery_fee, 2)
    points_earned = _points_for(total, rules)

    if not customer_id:
        created = sb.insert("customers", {
            "business_id": data.business_id,
            "name": data.customer_name,
            "email": data.customer_email,
            "phone": data.delivery_phone,
            "address": data.delivery_address,
            "city": data.delivery_city,
            "marketing_consent": False,
        })
        customer_id = (created or {}).get("id")

    order_payload = {
        "business_id": data.business_id,
        "customer_id": customer_id,
        "status": "Pending",
        "subtotal": round(subtotal, 2),
        "discount": discount,
        "delivery_fee": delivery_fee,
        "total": total,
        "points_earned": points_earned,
        "points_redeemed": redeem_points,
        "payment_method": data.payment_method,
        "payment_status": "Pending",
        "delivery_address": data.delivery_address,
        "delivery_city": data.delivery_city,
        "delivery_phone": data.delivery_phone,
        "customer_name": data.customer_name,
        "customer_email": data.customer_email,
        "notes": data.notes,
        "placed_at": datetime.utcnow().isoformat() + "Z",
    }
    order = sb.insert("orders", order_payload)
    if not order:
        raise ConflictError("Could not create the order")

    # Line items + inventory movement
    for line in lines:
        sb.insert("order_items", {
            "order_id": order["id"],
            "product_id": line["product_id"],
            "product_name": line["product_name"],
            "quantity": line["quantity"],
            "unit_price": line["unit_price"],
            "unit_cost": line["unit_cost"],
            "line_total": line["line_total"],
        })
        new_stock = line["stock"] - line["quantity"]
        sb.update("products", {"stock": new_stock}, {"id": line["product_id"]})
        sb.insert("inventory_transactions", {
            "business_id": data.business_id,
            "product_id": line["product_id"],
            "change": -line["quantity"],
            "type": "sale",
            "stock_after": new_stock,
            "notes": f"Order {order.get('order_number')}",
        })

    # Loyalty: redeem + earn exactly once
    if customer_id:
        balance = existing_points - redeem_points + points_earned
        if redeem_points > 0:
            sb.insert("loyalty_transactions", {
                "business_id": data.business_id,
                "customer_id": customer_id,
                "order_id": order["id"],
                "points": -redeem_points,
                "type": "redeemed",
                "balance_after": existing_points - redeem_points,
                "description": f"Redeemed on order {order.get('order_number')}",
            })
        if points_earned > 0:
            sb.insert("loyalty_transactions", {
                "business_id": data.business_id,
                "customer_id": customer_id,
                "order_id": order["id"],
                "points": points_earned,
                "type": "earned",
                "balance_after": balance,
                "description": f"Points for order {order.get('order_number')}",
            })
        from app.routes.loyalty import level_for

        sb.update("customers", {
            "loyalty_points": balance,
            "loyalty_level": level_for(balance, rules),
            "total_orders": int((sb.select_one("customers", {"id": customer_id}) or {})
                                .get("total_orders") or 0) + 1,
            "last_order_at": datetime.utcnow().isoformat() + "Z",
            "first_order_at": (sb.select_one("customers", {"id": customer_id}) or {})
                              .get("first_order_at") or datetime.utcnow().isoformat() + "Z",
        }, {"id": customer_id})

    # Referral: first order completes a pending referral for this customer
    if customer_id and data.referral_code:
        try:
            ref = sb.select_one(
                "referrals",
                {"business_id": data.business_id,
                 "code": data.referral_code.strip().upper()},
            )
            if ref and ref.get("status") == "Pending" and not ref.get("referred_customer_id"):
                sb.update("referrals",
                          {"referred_customer_id": customer_id, "status": "Completed"},
                          {"id": ref["id"]})
        except Exception:
            pass

    # Notify the owner
    try:
        sb.insert("notifications", {
            "business_id": data.business_id,
            "title": "New order received",
            "message": f"Order {order.get('order_number')} from {data.customer_name} "
                       f"totalling ₹{total:,.2f}.",
            "type": "success",
            "link": "/orders",
        })
    except Exception:
        pass

    items = sb.select("order_items", filters={"order_id": order["id"]})
    return success_response(
        order_summary(order, items),
        message="Order placed successfully",
        status_code=201,
    )


# ------------------------------------------------------------------ Read
@bp.get("")
@bp.get("/")
@require_auth
def list_orders():
    user = get_current_user()
    business_id = request.args.get("business_id")
    status = request.args.get("status")
    search = (request.args.get("q") or "").strip().lower()
    page = max(1, int(request.args.get("page", 1)))
    per_page = min(100, max(1, int(request.args.get("per_page", 50))))
    if not business_id:
        raise ValidationError("business_id is required")
    fetch_business(business_id, user["id"])

    filters = {"business_id": business_id}
    if status:
        filters["status"] = status
    rows = sb.select("orders", filters=filters, order="placed_at", ascending=False)

    if search:
        rows = [
            o for o in rows
            if search in (o.get("order_number") or "").lower()
            or search in (o.get("customer_name") or "").lower()
            or search in (o.get("customer_email") or "").lower()
            or search in (o.get("delivery_phone") or "").lower()
        ]

    total = len(rows)
    start = (page - 1) * per_page
    page_rows = rows[start:start + per_page]

    # Attach item counts
    out = []
    for o in page_rows:
        items = sb.select("order_items", filters={"order_id": o["id"]})
        out.append(order_summary(o, items))

    counts = {s: 0 for s in VALID_STATUSES}
    for o in rows:
        counts[o.get("status", "Pending")] = counts.get(o.get("status", "Pending"), 0) + 1

    return paginated_response(out, total, page, per_page, extra={"status_counts": counts})


@bp.get("/<order_id>")
@require_auth
def get_order(order_id):
    user = get_current_user()
    order = sb.select_one("orders", {"id": order_id})
    if not order:
        raise NotFoundError("Order not found")
    fetch_business(order["business_id"], user["id"])
    items = sb.select("order_items", filters={"order_id": order_id})
    return success_response(order_summary(order, items))


# ------------------------------------------------------------------ Update
@bp.patch("/<order_id>/status")
@bp.post("/<order_id>/status")
@require_auth
def update_status(order_id):
    user = get_current_user()
    order = sb.select_one("orders", {"id": order_id})
    if not order:
        raise NotFoundError("Order not found")
    fetch_business(order["business_id"], user["id"])

    body = request.get_json(silent=True) or {}
    status = body.get("status")
    if status not in VALID_STATUSES:
        raise ValidationError(f"status must be one of {VALID_STATUSES}")

    payload = {"status": status}
    if status == "Cancelled":
        payload["cancelled_reason"] = str(body.get("reason") or "Cancelled by owner")[:500]
        payload["payment_status"] = (
            "Refunded" if order.get("payment_status") == "Paid" else order.get("payment_status")
        )
    if status == "Delivered":
        payload["payment_status"] = (
            "Paid" if body.get("mark_paid", True) else order.get("payment_status")
        )

    updated = sb.update("orders", payload, {"id": order_id})

    # Restock on cancellation (only if not already cancelled)
    if status == CANCELLED and order.get("status") != CANCELLED:
        items = sb.select("order_items", filters={"order_id": order_id})
        for it in items:
            pid = it.get("product_id")
            if not pid:
                continue
            product = sb.select_one("products", {"id": pid})
            if not product:
                continue
            new_stock = int(product.get("stock") or 0) + int(it.get("quantity") or 0)
            sb.update("products", {"stock": new_stock}, {"id": pid})
            sb.insert("inventory_transactions", {
                "business_id": order["business_id"],
                "product_id": pid,
                "change": int(it.get("quantity") or 0),
                "type": "return",
                "stock_after": new_stock,
                "notes": f"Cancelled order {order.get('order_number')}",
            })

    return success_response(order_summary(updated), message=f"Order marked {status}")


@bp.patch("/<order_id>")
@require_auth
def update_order(order_id):
    """Update address / notes / payment reference."""
    user = get_current_user()
    order = sb.select_one("orders", {"id": order_id})
    if not order:
        raise NotFoundError("Order not found")
    fetch_business(order["business_id"], user["id"])

    body = request.get_json(silent=True) or {}
    allowed = {"delivery_address", "delivery_city", "delivery_phone", "notes",
               "customer_name", "customer_email", "payment_method",
               "payment_status", "payment_reference"}
    payload = {k: v for k, v in body.items() if k in allowed and v is not None}
    if not payload:
        raise ValidationError("No updatable fields provided")

    updated = sb.update("orders", payload, {"id": order_id})
    return success_response(order_summary(updated), message="Order updated")


@bp.delete("/<order_id>")
@require_auth
def delete_order(order_id):
    user = get_current_user()
    order = sb.select_one("orders", {"id": order_id})
    if not order:
        raise NotFoundError("Order not found")
    fetch_business(order["business_id"], user["id"])
    if order.get("status") not in (CANCELLED, "Pending"):
        raise ConflictError("Only pending or cancelled orders can be deleted")
    sb.delete("orders", {"id": order_id})
    return success_response(message="Order deleted")


# ------------------------------------------------------- Optional payment
@bp.post("/<order_id>/payment/link")
@require_auth
def payment_link(order_id):
    """Create a Razorpay payment link if configured.

    Card details are never stored in Supabase — Razorpay handles the entire
    payment page. If keys are missing we return a clear configuration message.
    """
    from app.config import Config

    user = get_current_user()
    order = sb.select_one("orders", {"id": order_id})
    if not order:
        raise NotFoundError("Order not found")
    fetch_business(order["business_id"], user["id"])

    if not (Config.RAZORPAY_KEY_ID and Config.RAZORPAY_KEY_SECRET):
        return success_response({
            "configured": False,
            "message": (
                "Payment gateway is not configured. Add RAZORPAY_KEY_ID and "
                "RAZORPAY_KEY_SECRET to backend/.env to enable online payments. "
                "Until then, orders use Cash on Delivery."
            ),
            "payment_method": order.get("payment_method"),
        })

    try:
        import requests as _requests

        resp = _requests.post(
            "https://api.razorpay.com/v1/payment_links",
            auth=(Config.RAZORPAY_KEY_ID, Config.RAZORPAY_KEY_SECRET),
            json={
                "amount": int(float(order.get("total") or 0) * 100),
                "currency": "INR",
                "reference_id": order.get("order_number"),
                "description": f"MarketMate order {order.get('order_number')}",
                "notify": {"sms": True, "email": bool(order.get("customer_email"))},
                "notes": {"order_id": str(order.get("id"))},
            },
            timeout=30,
        )
        if resp.status_code >= 400:
            return success_response({
                "configured": True,
                "ok": False,
                "message": "Razorpay rejected the request. Check your keys and account.",
            })
        data = resp.json()
        sb.update("orders", {"payment_reference": data.get("short_url")},
                  {"id": order_id})
        return success_response({
            "configured": True,
            "ok": True,
            "payment_url": data.get("short_url"),
            "payment_id": data.get("id"),
        }, message="Payment link created")
    except Exception:
        return success_response({
            "configured": True,
            "ok": False,
            "message": "Could not reach Razorpay. Please try again.",
        })
