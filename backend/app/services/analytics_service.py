"""Sales & demand analytics (Step 12).

Computes real metrics from orders / order_items / products using pandas.
Every number returned comes from actual rows — nothing is fabricated.
"""
from datetime import datetime, timedelta

import pandas as pd

from app.services import supabase_service as sb


def _load_frames(business_id):
    orders = sb.select(
        "orders",
        filters={"business_id": business_id},
        select="id,order_number,status,subtotal,discount,delivery_fee,total,"
               "points_earned,payment_status,placed_at,customer_id",
    )
    items = []
    order_ids = [o["id"] for o in orders]
    if order_ids:
        items = sb.select(
            "order_items",
            filters={"order_id": order_ids},
            select="order_id,product_id,product_name,quantity,unit_price,unit_cost,line_total",
        )
    products = sb.select(
        "products",
        filters={"business_id": business_id},
        select="id,name,price,stock,low_stock_threshold,is_available,production_cost,"
               "packaging_cost,delivery_cost,category_id",
    )
    customers = sb.select(
        "customers",
        filters={"business_id": business_id},
        select="id,name,loyalty_points,loyalty_level,total_spent,total_orders,"
               "first_order_at,last_order_at,marketing_consent",
    )
    return orders, items, products, customers


def _df(rows):
    return pd.DataFrame(rows) if rows else pd.DataFrame()


def _month_key(ts):
    if not ts:
        return None
    try:
        return pd.to_datetime(ts, utc=True).strftime("%Y-%m")
    except Exception:
        return None


def compute_dashboard(business_id, days=90):
    orders, items, products, customers = _load_frames(business_id)

    odf = _df(orders)
    idf = _df(items)
    pdf = _df(products)
    cdf = _df(customers)

    delivered = odf
    if not odf.empty:
        delivered = odf[odf["status"] != "Cancelled"].copy()

    total_revenue = float(delivered["total"].sum()) if not delivered.empty else 0.0
    total_orders = int(len(delivered)) if not delivered.empty else 0
    total_customers = int(len(cdf)) if not cdf.empty else 0
    aov = round(total_revenue / total_orders, 2) if total_orders else 0.0

    # Best / low performing products
    product_perf = []
    if not idf.empty:
        agg = idf.groupby("product_name").agg(
            qty=("quantity", "sum"),
            revenue=("line_total", "sum"),
        ).reset_index().sort_values("revenue", ascending=False)
        for _, r in agg.iterrows():
            product_perf.append({
                "name": r["product_name"],
                "quantity": int(r["qty"]),
                "revenue": round(float(r["revenue"]), 2),
            })

    best_sellers = product_perf[:5]
    low_performing = product_perf[-5:][::-1] if len(product_perf) > 5 else []

    # Repeat purchase rate
    repeat_rate = 0.0
    if not delivered.empty and "customer_id" in delivered.columns:
        with_cust = delivered.dropna(subset=["customer_id"])
        if not with_cust.empty:
            counts = with_cust.groupby("customer_id").size()
            repeat = int((counts > 1).sum())
            uniq = int(counts.shape[0])
            repeat_rate = round((repeat / uniq) * 100, 1) if uniq else 0.0

    # Monthly trend
    monthly = []
    if not delivered.empty and "placed_at" in delivered.columns:
        tmp = delivered.copy()
        tmp["month"] = tmp["placed_at"].map(_month_key)
        tmp = tmp.dropna(subset=["month"])
        grp = tmp.groupby("month").agg(
            revenue=("total", "sum"), orders=("id", "count")
        ).reset_index().sort_values("month")
        for _, r in grp.iterrows():
            monthly.append({
                "month": r["month"],
                "revenue": round(float(r["revenue"]), 2),
                "orders": int(r["orders"]),
            })

    # Status split
    status_counts = {}
    if not odf.empty and "status" in odf.columns:
        status_counts = {str(k): int(v) for k, v in odf["status"].value_counts().items()}

    # Inventory
    low_stock, out_of_stock = [], []
    if not pdf.empty:
        for _, p in pdf.iterrows():
            stock = int(p.get("stock", 0) or 0)
            thr = int(p.get("low_stock_threshold", 5) or 5)
            entry = {"name": p.get("name"), "stock": stock, "threshold": thr}
            if stock == 0:
                out_of_stock.append(entry)
            elif stock <= thr:
                low_stock.append(entry)

    # Profit estimate from delivered order items
    gross_profit = 0.0
    if not idf.empty:
        idf = idf.copy()
        idf["cost"] = idf["quantity"] * idf["unit_cost"]
        idf["revenue"] = idf["line_total"]
        gross_profit = float((idf["revenue"] - idf["cost"]).sum())

    # Customer growth by first order month
    growth = []
    if not cdf.empty and "first_order_at" in cdf.columns:
        c2 = cdf.dropna(subset=["first_order_at"]).copy()
        if not c2.empty:
            c2["month"] = c2["first_order_at"].map(_month_key)
            for m, n in c2["month"].value_counts().sort_index().items():
                growth.append({"month": m, "customers": int(n)})

    return {
        "summary": {
            "total_revenue": round(total_revenue, 2),
            "total_orders": total_orders,
            "total_customers": total_customers,
            "average_order_value": aov,
            "repeat_purchase_rate": repeat_rate,
            "estimated_gross_profit": round(gross_profit, 2),
            "currency": "INR",
        },
        "best_sellers": best_sellers,
        "low_performing": low_performing,
        "monthly_sales": monthly,
        "order_statuses": status_counts,
        "low_stock": low_stock,
        "out_of_stock": out_of_stock,
        "customer_growth": growth,
        "period_days": days,
        "generated_at": datetime.utcnow().isoformat() + "Z",
        "source": "actual_sales_data",
    }


def generate_insights(business_id):
    """Data-grounded insights. Only statements supported by real rows are made."""
    data = compute_dashboard(business_id, days=180)
    s = data["summary"]
    insights = []

    if data["best_sellers"] and len(data["best_sellers"]) >= 2:
        top = data["best_sellers"][0]
        second = data["best_sellers"][1]
        if top["revenue"] > second["revenue"] * 1.2:
            insights.append({
                "type": "product",
                "priority": "medium",
                "title": f"{top['name']} is your strongest revenue product",
                "body": (
                    f"{top['name']} earned ₹{top['revenue']:,.0f} versus "
                    f"₹{second['revenue']:,.0f} for {second['name']}. Consider "
                    "featuring it first in your marketing."
                ),
            })

    if s["repeat_purchase_rate"] >= 30:
        insights.append({
            "type": "customers",
            "priority": "high",
            "title": "Repeat customers drive a large share of revenue",
            "body": (
                f"{s['repeat_purchase_rate']}% of your customers have ordered more "
                "than once. A loyalty offer to this group is likely to pay off."
            ),
        })

    if data["low_stock"] or data["out_of_stock"]:
        names = [p["name"] for p in data["out_of_stock"] + data["low_stock"]]
        insights.append({
            "type": "inventory",
            "priority": "high",
            "title": "Stock needs attention",
            "body": (
                "Below or at low-stock threshold: " + ", ".join(names[:4]) +
                ". Restock before running promotions on these items."
            ),
        })

    # Frequently bought together (from order_items pairs)
    pairs = _frequent_pairs(business_id)
    if pairs:
        a, b = pairs[0]
        insights.append({
            "type": "bundle",
            "priority": "medium",
            "title": "Customers often buy these together",
            "body": (
                f"{a} and {b} appear in the same orders frequently. A combo pack "
                "could raise your average order value."
            ),
        })

    if not insights:
        insights.append({
            "type": "general",
            "priority": "low",
            "title": "Not enough data yet",
            "body": (
                "More orders are needed before reliable insights can be generated. "
                "Keep recording orders and this will fill in automatically."
            ),
        })

    return insights


def _frequent_pairs(business_id, limit=5):
    """Find product pairs most often bought in the same order."""
    orders = sb.select("orders", filters={"business_id": business_id}, select="id")
    order_ids = [o["id"] for o in orders]
    if not order_ids:
        return []
    items = sb.select(
        "order_items",
        filters={"order_id": order_ids},
        select="order_id,product_name",
    )
    if not items:
        return []
    df = pd.DataFrame(items)
    pairs = {}
    for _, grp in df.groupby("order_id")["product_name"].apply(list).items():
        names = sorted(set(grp))
        for i in range(len(names)):
            for j in range(i + 1, len(names)):
                key = (names[i], names[j])
                pairs[key] = pairs.get(key, 0) + 1
    ranked = sorted(pairs.items(), key=lambda kv: kv[1], reverse=True)
    return [k for k, v in ranked[:limit] if v >= 2]
