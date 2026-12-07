"""Data models.

MarketMate stores data in Supabase PostgreSQL, so there is no ORM layer.
This package holds row-shaping helpers and computed-field logic that give
request/response payloads their consistent shape.
"""
from app.models.entities import (  # noqa: F401
    calculate_product_margin,
    order_summary,
    public_product,
    serialize_business,
    serialize_product,
)
