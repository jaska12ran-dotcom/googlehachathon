"""Smart pricing assistant (Step 13).

All figures are deterministic arithmetic from owner-supplied inputs.
Nothing here changes stored product prices automatically.
"""
from app.utils.validators import PricingRequest


def calculate(req: PricingRequest):
    production = float(req.production_cost or 0)
    packaging = float(req.packaging_cost or 0)
    delivery = float(req.delivery_cost or 0)
    fee_pct = float(req.platform_fee_percent or 0)
    margin_pct = float(req.desired_margin_percent or 0)
    discount_pct = float(req.discount_percent or 0)

    total_cost = round(production + packaging + delivery, 2)

    # Break-even: price must cover cost plus platform fee on the sale.
    denom = 1 - (fee_pct / 100.0)
    if denom <= 0:
        denom = 0.01
    break_even = round(total_cost / denom, 2) if total_cost else 0.0

    # Desired-margin price. Margin is measured on the selling price AFTER the
    # platform fee, so: margin = 1 - cost/price - fee  =>  price = cost/(1-fee-margin)
    margin_frac = min(max(margin_pct, 0), 99) / 100.0
    fee_frac = fee_pct / 100.0
    target_denom = 1 - fee_frac - margin_frac
    if target_denom <= 0.01:
        # Requested margin plus fees exceed 100% — clamp to the steepest viable price.
        target_denom = 0.01
    suggested = round(total_cost / target_denom, 2) if total_cost else 0.0

    # Discounted selling price
    discounted = round(suggested * (1 - discount_pct / 100.0), 2)

    def _margin(price):
        if price <= 0:
            return 0.0
        fee = price * (fee_pct / 100.0)
        profit = price - total_cost - fee
        return round((profit / price) * 100.0, 2)

    def _profit(price):
        fee = price * (fee_pct / 100.0)
        return round(price - total_cost - fee, 2)

    current = float(req.current_price) if req.current_price not in (None, 0) else None

    result = {
        "total_cost": total_cost,
        "break_even_price": break_even,
        "suggested_price": suggested,
        "discounted_price": discounted,
        "profit_at_suggested": _profit(suggested),
        "profit_at_discounted": _profit(discounted),
        "margin_at_suggested": _margin(suggested),
        "margin_at_discounted": _margin(discounted),
        "break_even_margin": _margin(break_even),
        "currency": "INR",
        "inputs": {
            "production_cost": production,
            "packaging_cost": packaging,
            "delivery_cost": delivery,
            "platform_fee_percent": fee_pct,
            "desired_margin_percent": margin_pct,
            "discount_percent": discount_pct,
            "competitor_price": req.competitor_price,
            "current_price": req.current_price,
        },
        "warnings": [],
        "notes": [
            "Suggested price is calculated only from the costs you entered. "
            "Your existing product price is never changed automatically.",
        ],
    }

    # Warnings
    if discount_pct > 0 and result["profit_at_discounted"] <= 0:
        result["warnings"].append(
            f"A {discount_pct:g}% discount would produce a loss of "
            f"₹{abs(result['profit_at_discounted']):.2f} per unit. "
            "Do not apply this discount as-is."
        )
    if current:
        result["current_price"] = current
        result["current_margin"] = _margin(current)
        result["current_profit"] = _profit(current)
        if current < break_even:
            result["warnings"].append(
                f"Your current price ₹{current:.2f} is below the break-even price "
                f"₹{break_even:.2f} for the costs entered."
            )
        delta = round(suggested - current, 2)
        result["price_gap"] = delta
        if delta > 0:
            result["notes"].append(
                f"Your listed price is ₹{delta:.2f} below the suggested price."
            )
        elif delta < 0:
            result["notes"].append(
                f"Your listed price is ₹{abs(delta):.2f} above the suggested price — "
                "the market may still support it."
            )

    if req.competitor_price:
        cp = float(req.competitor_price)
        result["competitor_price"] = cp
        if suggested > cp:
            result["notes"].append(
                f"Suggested price ₹{suggested:.2f} is above the competitor price "
                f"₹{cp:.2f}. Emphasise handmade quality to justify the difference."
            )
        else:
            result["notes"].append(
                f"Suggested price ₹{suggested:.2f} is at or below the competitor "
                f"price ₹{cp:.2f}."
            )

    if not result["warnings"]:
        result["warnings"].append("No loss-making discount detected for these inputs.")

    return result
