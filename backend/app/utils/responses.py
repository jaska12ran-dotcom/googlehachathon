"""Structured JSON response helpers."""
from flask import jsonify


def success_response(data=None, message=None, status_code=200, meta=None):
    body = {"success": True}
    if message:
        body["message"] = message
    if data is not None:
        body["data"] = data
    if meta:
        body["meta"] = meta
    return jsonify(body), status_code


def error_response(message, status_code=400, code="error", details=None):
    body = {
        "success": False,
        "error": {"code": code, "message": message},
    }
    if details:
        body["error"]["details"] = details
    return jsonify(body), status_code


def paginated_response(items, total, page, per_page, extra=None):
    meta = {
        "total": total,
        "page": page,
        "per_page": per_page,
        "pages": max(1, -(-total // per_page)) if per_page else 1,
    }
    if extra:
        meta.update(extra)
    return success_response(data=items, meta=meta)
