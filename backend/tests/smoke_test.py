"""Backend smoke tests.

Run:  python tests/smoke_test.py

These tests validate wiring, validation, pricing maths and security helpers
without requiring live Supabase or Gemini credentials.
"""
import os
import sys
import unittest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

os.environ.setdefault("FLASK_ENV", "development")
os.environ.setdefault("SUPABASE_URL", "")
os.environ.setdefault("SUPABASE_ANON_KEY", "")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "")
os.environ.setdefault("GEMINI_API_KEY", "")

from app import create_app  # noqa: E402
from app.services import pricing_service  # noqa: E402
from app.services.gemini_service import enforce_schema, screen_claims  # noqa: E402
from app.utils.security import safe_filename, validate_image_bytes  # noqa: E402
from app.utils.errors import ValidationError  # noqa: E402
from app.utils.validators import PricingRequest, parse  # noqa: E402
from app.models.entities import calculate_product_margin  # noqa: E402

app = create_app("development")
client = app.test_client()


class HealthTests(unittest.TestCase):
    def test_health_reachable(self):
        res = client.get("/api/health")
        self.assertEqual(res.status_code, 200)
        body = res.get_json()
        self.assertTrue(body["success"])
        self.assertIn("supabase_configured", body)
        self.assertIn("gemini_configured", body)
        self.assertFalse(body["supabase_configured"])  # no creds in test env

    def test_unknown_api_route_404(self):
        res = client.get("/api/definitely-not-a-route")
        self.assertEqual(res.status_code, 404)
        self.assertFalse(res.get_json()["success"])

    def test_wrong_method_405(self):
        res = client.delete("/api/health")
        self.assertEqual(res.status_code, 405)


class AuthGuardTests(unittest.TestCase):
    def test_protected_route_requires_token(self):
        res = client.get("/api/products")
        self.assertEqual(res.status_code, 401)
        self.assertEqual(res.get_json()["error"]["code"], "unauthorized")

    def test_garbage_token_rejected(self):
        res = client.get(
            "/api/products",
            headers={"Authorization": "Bearer not-a-real-token"},
        )
        self.assertEqual(res.status_code, 401)

    def test_missing_json_body_rejected(self):
        res = client.post(
            "/api/auth/login",
            data="not json",
            content_type="text/plain",
        )
        self.assertEqual(res.status_code, 422)


class PricingTests(unittest.TestCase):
    """Step 13 — deterministic maths must be correct."""

    def _calc(self, **kw):
        defaults = dict(
            production_cost=100, packaging_cost=20, delivery_cost=30,
            platform_fee_percent=2, desired_margin_percent=30,
        )
        defaults.update(kw)
        return pricing_service.calculate(parse(PricingRequest, defaults))

    def test_total_cost(self):
        r = self._calc()
        self.assertEqual(r["total_cost"], 150.0)

    def test_break_even_covers_platform_fee(self):
        r = self._calc()
        # 150 / (1 - 0.02) = 153.06
        self.assertAlmostEqual(r["break_even_price"], 153.06, places=2)

    def test_suggested_price_hits_desired_margin(self):
        r = self._calc()
        self.assertAlmostEqual(r["margin_at_suggested"], 30.0, delta=0.5)

    def test_discount_that_loses_money_is_flagged(self):
        r = self._calc(discount_percent=80)
        self.assertLess(r["profit_at_discounted"], 0)
        self.assertTrue(any("loss" in w.lower() for w in r["warnings"]))

    def test_zero_cost_is_safe(self):
        r = self._calc(production_cost=0, packaging_cost=0, delivery_cost=0)
        self.assertEqual(r["break_even_price"], 0)
        self.assertEqual(r["suggested_price"], 0)

    def test_price_gap_against_current_price(self):
        r = self._calc(current_price=100)
        self.assertEqual(r["current_price"], 100)
        self.assertTrue(r["warnings"])  # below break-even


class MarginTests(unittest.TestCase):
    def test_simple_margin(self):
        m = calculate_product_margin({
            "price": 200, "production_cost": 80,
            "packaging_cost": 10, "delivery_cost": 10,
        })
        self.assertEqual(m["total_cost"], 100)
        self.assertEqual(m["estimated_profit"], 100)
        self.assertEqual(m["profit_margin_percent"], 50)
        self.assertFalse(m["is_loss_making"])

    def test_loss_making_detected(self):
        m = calculate_product_margin({
            "price": 50, "production_cost": 40,
            "packaging_cost": 15, "delivery_cost": 5,
        })
        self.assertTrue(m["is_loss_making"])

    def test_zero_price_no_division_error(self):
        m = calculate_product_margin({"price": 0, "production_cost": 10})
        self.assertEqual(m["profit_margin_percent"], 0)


class ClaimScreeningTests(unittest.TestCase):
    """AI must never emit unverified health/certification claims."""

    def test_strips_medical_claim(self):
        cleaned, flagged = screen_claims({"body": "This pickle cures digestion problems"})
        self.assertEqual(len(flagged), 1)
        self.assertNotIn("cures", cleaned["body"].lower())

    def test_strips_certification_claim(self):
        cleaned, flagged = screen_claims({"t": "100% organic and FSSAI certified"})
        self.assertTrue(flagged)

    def test_clean_text_untouched(self):
        text = "Homemade mango pickle with mustard and sesame oil"
        cleaned, flagged = screen_claims({"t": text})
        self.assertEqual(flagged, [])
        self.assertEqual(cleaned["t"], text)

    def test_walks_nested_structures(self):
        cleaned, flagged = screen_claims(
            {"a": ["fine", "clinically proven"], "b": {"c": "doctor recommended"}}
        )
        self.assertEqual(len(flagged), 2)
        self.assertNotIn("clinically", str(cleaned).lower())

    def test_schema_enforcement_fills_missing_keys(self):
        out = enforce_schema(
            {"title": "X", "extra": 1},
            {"title": "", "cta": "", "hashtags": []},
            {"cta": "Order now"},
        )
        self.assertEqual(out["title"], "X")
        self.assertEqual(out["cta"], "Order now")
        self.assertEqual(out["extra"], 1)


class UploadSecurityTests(unittest.TestCase):
    def test_accepts_real_png(self):
        self.assertEqual(
            validate_image_bytes(b"\x89PNG\r\n\x1a\nrest", "a.png"), "png"
        )

    def test_accepts_real_jpeg(self):
        self.assertEqual(validate_image_bytes(b"\xff\xd8\xff\xe0data", "a.jpg"), "jpeg")

    def test_rejects_executable_disguised_as_image(self):
        with self.assertRaises(ValidationError):
            validate_image_bytes(b"MZ\x90\x00fake", "evil.png")

    def test_rejects_oversized_file(self):
        big = b"\x89PNG\r\n\x1a\n" + b"0" * (7 * 1024 * 1024)
        with self.assertRaises(ValidationError):
            validate_image_bytes(big, "big.png")

    def test_rejects_disallowed_extension(self):
        with self.assertRaises(ValidationError):
            validate_image_bytes(b"\x89PNG\r\n\x1a\n", "a.svg")

    def test_filename_sanitised(self):
        self.assertNotIn("..", safe_filename("../../etc/passwd"))
        self.assertNotIn(" ", safe_filename("my photo (1).png"))
        self.assertEqual(len(safe_filename("x" * 500)), 100)


class ValidatorTests(unittest.TestCase):
    def test_parse_reports_field_errors(self):
        with self.assertRaises(ValidationError) as ctx:
            parse(PricingRequest, {"production_cost": -5})
        self.assertTrue(ctx.exception.details)

    def test_product_requires_name(self):
        from app.utils.validators import ProductIn
        from pydantic import ValidationError as PD

        with self.assertRaises(PD):
            ProductIn.model_validate({"name": "", "price": 10})

    def test_order_items_minimum(self):
        from app.utils.validators import OrderIn
        from pydantic import ValidationError as PD

        with self.assertRaises(PD):
            OrderIn.model_validate({"business_id": "b", "customer_name": "x", "items": []})


class RouteTableTests(unittest.TestCase):
    """Every blueprint must be registered."""

    EXPECTED = [
        "/api/health", "/api/auth/login", "/api/auth/register", "/api/auth/me",
        "/api/business", "/api/products", "/api/products/categories",
        "/api/marketing/generate", "/api/campaigns/plan",
        "/api/customers/segments", "/api/orders", "/api/analytics/dashboard",
        "/api/loyalty/summary", "/api/recommendations/pricing",
        "/api/storefront/products",
    ]

    def test_expected_routes_exist(self):
        paths = {str(r) for r in app.url_map.iter_rules()}
        for p in self.EXPECTED:
            self.assertIn(p, paths, f"missing route: {p}")

    def test_no_service_key_leak_in_health(self):
        body = client.get("/api/health").get_json()
        blob = str(body).lower()
        self.assertNotIn("service_role", blob)
        self.assertNotIn("gemini_api_key", blob)


if __name__ == "__main__":
    unittest.main(verbosity=2)
