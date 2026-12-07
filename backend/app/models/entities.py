"""Row-shaping and computed-field helpers."""


def calculate_product_margin(product):
    """Return cost, profit and margin for a product dict."""
    price = float(product.get("price") or 0)
    cost = (
        float(product.get("production_cost") or 0)
        + float(product.get("packaging_cost") or 0)
        + float(product.get("delivery_cost") or 0)
    )
    profit = round(price - cost, 2)
    margin = round((profit / price) * 100, 2) if price else 0.0
    return {
        "total_cost": round(cost, 2),
        "estimated_profit": profit,
        "profit_margin_percent": margin,
        "is_loss_making": profit < 0,
    }


def serialize_product(product, include_private=True):
    """Product payload for the owner dashboard."""
    data = dict(product)
    data.update(calculate_product_margin(product))
    stock = int(product.get("stock") or 0)
    threshold = int(product.get("low_stock_threshold") or 5)
    data["low_stock"] = 0 < stock <= threshold
    data["out_of_stock"] = stock == 0
    if not include_private:
        # Strip cost fields for customer-facing responses
        for key in (
            "production_cost",
            "packaging_cost",
            "delivery_cost",
            "total_cost",
            "estimated_profit",
            "profit_margin_percent",
            "is_loss_making",
            "low_stock_threshold",
            "business_id",
        ):
            data.pop(key, None)
    return data


def public_product(product):
    """Minimal, safe product payload for the storefront."""
    return {
        "id": product.get("id"),
        "business_id": product.get("business_id"),
        "name": product.get("name"),
        "short_description": product.get("short_description"),
        "description": product.get("description"),
        "price": float(product.get("price") or 0),
        "stock": int(product.get("stock") or 0),
        "image_url": product.get("image_url"),
        "images": product.get("images") or [],
        "weight": product.get("weight"),
        "tags": product.get("tags") or [],
        "category_name": product.get("category_name"),
        "is_available": product.get("is_available", True),
    }


def serialize_business(business):
    """Business profile payload (no secrets stored here)."""
    return {
        "id": business.get("id"),
        "owner_id": business.get("owner_id"),
        "name": business.get("name"),
        "description": business.get("description"),
        "category": business.get("category"),
        "location": business.get("location"),
        "contact_number": business.get("contact_number"),
        "email": business.get("email"),
        "logo_url": business.get("logo_url"),
        "website": business.get("website"),
        "social_instagram": business.get("social_instagram"),
        "social_facebook": business.get("social_facebook"),
        "social_whatsapp": business.get("social_whatsapp"),
        "target_customer_group": business.get("target_customer_group"),
        "marketing_language": business.get("marketing_language"),
        "currency": business.get("currency", "INR"),
        "is_active": business.get("is_active", True),
        "created_at": business.get("created_at"),
        "updated_at": business.get("updated_at"),
    }


def order_summary(order, items=None):
    """Order payload with optional line items."""
    data = {
        "id": order.get("id"),
        "order_number": order.get("order_number"),
        "business_id": order.get("business_id"),
        "customer_id": order.get("customer_id"),
        "status": order.get("status"),
        "subtotal": float(order.get("subtotal") or 0),
        "discount": float(order.get("discount") or 0),
        "delivery_fee": float(order.get("delivery_fee") or 0),
        "total": float(order.get("total") or 0),
        "points_earned": int(order.get("points_earned") or 0),
        "points_redeemed": int(order.get("points_redeemed") or 0),
        "payment_method": order.get("payment_method"),
        "payment_status": order.get("payment_status"),
        "payment_reference": order.get("payment_reference"),
        "customer_name": order.get("customer_name"),
        "customer_email": order.get("customer_email"),
        "delivery_address": order.get("delivery_address"),
        "delivery_city": order.get("delivery_city"),
        "delivery_phone": order.get("delivery_phone"),
        "notes": order.get("notes"),
        "cancelled_reason": order.get("cancelled_reason"),
        "placed_at": order.get("placed_at"),
        "updated_at": order.get("updated_at"),
    }
    if items is not None:
        data["items"] = [
            {
                "id": i.get("id"),
                "product_id": i.get("product_id"),
                "product_name": i.get("product_name"),
                "quantity": int(i.get("quantity") or 0),
                "unit_price": float(i.get("unit_price") or 0),
                "line_total": float(i.get("line_total") or 0),
            }
            for i in items
        ]
    return data
