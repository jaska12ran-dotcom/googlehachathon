"""MarketMate AI Flask application factory."""
import logging
import os

from flask import Flask, jsonify, request

from app.config import CONFIGS
from app.extensions import cors, limiter
from app.utils.errors import register_error_handlers


def create_app(config_name=None):
    config_name = config_name or os.environ.get("FLASK_ENV", "development")
    if config_name not in CONFIGS:
        config_name = "development"

    app = Flask(__name__)
    app.config.from_object(CONFIGS[config_name])

    _configure_logging(app)
    cors.init_app(
        app,
        resources={r"/api/*": {"origins": app.config.get("CORS_ORIGINS", "*")}},
        supports_credentials=True,
    )
    limiter.init_app(app)

    register_error_handlers(app)
    register_routes(app)
    register_health(app)

    return app


def _configure_logging(app):
    level = logging.DEBUG if app.debug else logging.INFO
    logging.basicConfig(
        level=level,
        format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
    )
    app.logger.setLevel(level)


def register_health(app):
    @app.get("/api/health")
    def health():
        from app.config import Config
        from app.services import gemini_service

        return jsonify(
            {
                "success": True,
                "service": "marketmate-ai-backend",
                "supabase_configured": Config.is_configured(),
                "gemini_configured": gemini_service.is_configured(),
                "razorpay_configured": bool(
                    Config.RAZORPAY_KEY_ID and Config.RAZORPAY_KEY_SECRET
                ),
                "environment": os.environ.get("FLASK_ENV", "development"),
            }
        )


def register_routes(app):
    """Register all API blueprints."""
    from app.routes import (
        analytics,
        auth,
        business,
        campaigns,
        customers,
        loyalty,
        marketing,
        orders,
        products,
        recommendations,
        storefront,
    )

    app.register_blueprint(auth.bp, url_prefix="/api/auth")
    app.register_blueprint(business.bp, url_prefix="/api/business")
    app.register_blueprint(products.bp, url_prefix="/api/products")
    app.register_blueprint(marketing.bp, url_prefix="/api/marketing")
    app.register_blueprint(campaigns.bp, url_prefix="/api/campaigns")
    app.register_blueprint(customers.bp, url_prefix="/api/customers")
    app.register_blueprint(orders.bp, url_prefix="/api/orders")
    app.register_blueprint(analytics.bp, url_prefix="/api/analytics")
    app.register_blueprint(loyalty.bp, url_prefix="/api/loyalty")
    app.register_blueprint(recommendations.bp, url_prefix="/api/recommendations")
    app.register_blueprint(storefront.bp, url_prefix="/api/storefront")
