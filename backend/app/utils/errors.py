"""Centralized error handling."""


class APIError(Exception):
    """Base API error carrying an HTTP status code."""

    def __init__(self, message, status_code=400, code=None, details=None):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.code = code or _default_code(status_code)
        self.details = details


class ValidationError(APIError):
    def __init__(self, message="Validation failed", details=None):
        super().__init__(message, 422, "validation_error", details)


class UnauthorizedError(APIError):
    def __init__(self, message="Authentication required"):
        super().__init__(message, 401, "unauthorized")


class ForbiddenError(APIError):
    def __init__(self, message="You do not have access to this resource"):
        super().__init__(message, 403, "forbidden")


class NotFoundError(APIError):
    def __init__(self, message="Resource not found"):
        super().__init__(message, 404, "not_found")


class ConflictError(APIError):
    def __init__(self, message="Resource already exists"):
        super().__init__(message, 409, "conflict")


class UpstreamError(APIError):
    """External service (Gemini / Supabase) failure."""

    def __init__(self, message="Upstream service unavailable", details=None):
        super().__init__(message, 502, "upstream_error", details)


class NotConfiguredError(APIError):
    def __init__(self, message="This integration is not configured yet"):
        super().__init__(message, 503, "not_configured")


def _default_code(status_code):
    return {
        400: "bad_request",
        401: "unauthorized",
        403: "forbidden",
        404: "not_found",
        409: "conflict",
        422: "validation_error",
        429: "rate_limited",
        500: "server_error",
        502: "upstream_error",
        503: "not_configured",
    }.get(status_code, "error")


def register_error_handlers(app):
    """Attach JSON error handlers to the Flask app."""

    @app.errorhandler(APIError)
    def handle_api_error(err):
        from app.utils.responses import error_response

        return error_response(err.message, err.status_code, err.code, err.details)

    @app.errorhandler(404)
    def handle_404(_):
        from app.utils.responses import error_response

        return error_response("Endpoint not found", 404, "not_found")

    @app.errorhandler(405)
    def handle_405(_):
        from app.utils.responses import error_response

        return error_response("Method not allowed", 405, "method_not_allowed")

    @app.errorhandler(413)
    def handle_413(_):
        from app.utils.responses import error_response

        return error_response("File too large (max 6 MB)", 413, "payload_too_large")

    @app.errorhandler(429)
    def handle_429(_):
        from app.utils.responses import error_response

        return error_response("Too many requests, please slow down", 429, "rate_limited")

    @app.errorhandler(Exception)
    def handle_unexpected(err):  # noqa: ANN001
        app.logger.exception("Unhandled error: %s", err)
        from app.utils.responses import error_response

        return error_response("An unexpected error occurred", 500, "server_error")
