"""Pydantic request-body validators."""
from datetime import date
from typing import Any, List, Optional

from pydantic import BaseModel, Field, field_validator

from app.utils.errors import ValidationError


class BusinessIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    description: Optional[str] = Field(default=None, max_length=4000)
    category: Optional[str] = Field(default=None, max_length=120)
    location: Optional[str] = Field(default=None, max_length=200)
    contact_number: Optional[str] = Field(default=None, max_length=40)
    email: Optional[str] = Field(default=None, max_length=200)
    logo_url: Optional[str] = Field(default=None, max_length=1000)
    website: Optional[str] = Field(default=None, max_length=500)
    social_instagram: Optional[str] = Field(default=None, max_length=500)
    social_facebook: Optional[str] = Field(default=None, max_length=500)
    social_whatsapp: Optional[str] = Field(default=None, max_length=500)
    target_customer_group: Optional[str] = Field(default=None, max_length=500)
    marketing_language: Optional[str] = Field(default="English", max_length=60)
    currency: Optional[str] = Field(default="INR", max_length=8)

    @field_validator("name")
    @classmethod
    def name_not_blank(cls, v):
        if not v or not v.strip():
            raise ValueError("Business name is required")
        return v.strip()


class ProfileIn(BaseModel):
    full_name: Optional[str] = Field(default=None, max_length=150)
    phone: Optional[str] = Field(default=None, max_length=40)
    avatar_url: Optional[str] = Field(default=None, max_length=1000)
    preferred_language: Optional[str] = Field(default=None, max_length=60)


class CategoryIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    description: Optional[str] = Field(default=None, max_length=1000)


class ProductIn(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    description: Optional[str] = Field(default=None, max_length=6000)
    short_description: Optional[str] = Field(default=None, max_length=300)
    category_id: Optional[str] = None
    price: float = Field(ge=0)
    production_cost: float = Field(default=0, ge=0)
    packaging_cost: float = Field(default=0, ge=0)
    delivery_cost: float = Field(default=0, ge=0)
    stock: int = Field(default=0, ge=0)
    low_stock_threshold: int = Field(default=5, ge=0)
    image_url: Optional[str] = Field(default=None, max_length=1000)
    ingredients: Optional[str] = Field(default=None, max_length=4000)
    additional_info: Optional[str] = Field(default=None, max_length=4000)
    manufacturing_date: Optional[date] = None
    expiry_date: Optional[date] = None
    weight: Optional[str] = Field(default=None, max_length=60)
    is_available: bool = True
    is_published: bool = False
    tags: List[str] = []

    @field_validator("name")
    @classmethod
    def strip_name(cls, v):
        return v.strip()


class CustomerIn(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    email: Optional[str] = Field(default=None, max_length=200)
    phone: Optional[str] = Field(default=None, max_length=40)
    address: Optional[str] = Field(default=None, max_length=600)
    city: Optional[str] = Field(default=None, max_length=120)
    notes: Optional[str] = Field(default=None, max_length=2000)
    tags: List[str] = []
    marketing_consent: bool = False


class OrderItemIn(BaseModel):
    product_id: str
    quantity: int = Field(gt=0, le=1000)


class OrderIn(BaseModel):
    business_id: str
    customer_name: str = Field(min_length=1, max_length=150)
    customer_email: Optional[str] = Field(default=None, max_length=200)
    delivery_phone: Optional[str] = Field(default=None, max_length=40)
    delivery_address: Optional[str] = Field(default=None, max_length=600)
    delivery_city: Optional[str] = Field(default=None, max_length=120)
    payment_method: str = Field(default="COD", max_length=40)
    notes: Optional[str] = Field(default=None, max_length=1000)
    items: List[OrderItemIn] = Field(min_length=1)
    referral_code: Optional[str] = Field(default=None, max_length=40)
    redeem_points: int = Field(default=0, ge=0)


class CampaignIn(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    product_id: Optional[str] = None
    objective: Optional[str] = Field(default=None, max_length=200)
    target_audience: Optional[str] = Field(default=None, max_length=500)
    budget: Optional[float] = Field(default=None, ge=0)
    duration_days: Optional[int] = Field(default=None, ge=1, le=365)
    channel: Optional[str] = Field(default=None, max_length=80)
    status: Optional[str] = Field(default="Draft")
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    schedule: Optional[dict] = None
    strategy: Optional[dict] = None
    content: Optional[dict] = None
    metrics: Optional[dict] = None


class ReviewIn(BaseModel):
    product_id: str
    rating: int = Field(ge=1, le=5)
    title: Optional[str] = Field(default=None, max_length=200)
    comment: Optional[str] = Field(default=None, max_length=4000)
    customer_id: Optional[str] = None
    order_id: Optional[str] = None


class ExpenseIn(BaseModel):
    category: str = Field(min_length=1, max_length=80)
    amount: float = Field(ge=0)
    description: Optional[str] = Field(default=None, max_length=1000)
    expense_date: Optional[date] = None


class AIContentRequest(BaseModel):
    """Step 3: AI product selling assistant."""

    business_id: str
    product_name: str = Field(min_length=1, max_length=200)
    product_details: Optional[str] = Field(default=None, max_length=4000)
    tone: Optional[str] = Field(default="professional")
    language: Optional[str] = Field(default="English")
    product_id: Optional[str] = None


class PosterRequest(BaseModel):
    """Step 4: AI poster / ad studio."""

    business_id: str
    product_name: str = Field(min_length=1, max_length=200)
    product_details: Optional[str] = Field(default=None, max_length=3000)
    campaign_type: Optional[str] = Field(default="social_post")
    tone: Optional[str] = Field(default="friendly")
    language: Optional[str] = Field(default="English")
    template: Optional[str] = Field(default="instagram_square")


class CampaignPlanRequest(BaseModel):
    """Step 5: AI campaign planner."""

    business_id: str
    product_id: Optional[str] = None
    product_name: Optional[str] = None
    target_audience: Optional[str] = Field(default=None, max_length=500)
    objective: Optional[str] = Field(default="sales", max_length=200)
    budget: float = Field(default=0, ge=0)
    duration_days: int = Field(default=14, ge=1, le=365)
    channel: Optional[str] = Field(default="Instagram", max_length=80)
    language: Optional[str] = Field(default="English")


class BundleRequest(BaseModel):
    """Step 6: combo / bundle generator."""

    business_id: str
    bundle_type: Optional[str] = Field(default="bestseller")
    max_discount_percent: float = Field(default=20, ge=0, le=80)
    language: Optional[str] = Field(default="English")


class PricingRequest(BaseModel):
    """Step 13: pricing assistant."""

    production_cost: float = Field(ge=0)
    packaging_cost: float = Field(default=0, ge=0)
    delivery_cost: float = Field(default=0, ge=0)
    platform_fee_percent: float = Field(default=0, ge=0, le=100)
    desired_margin_percent: float = Field(default=30, ge=0, le=900)
    competitor_price: Optional[float] = Field(default=None, ge=0)
    current_price: Optional[float] = Field(default=None, ge=0)
    discount_percent: float = Field(default=0, ge=0, le=90)


class ReviewAnalysisRequest(BaseModel):
    """Step 11: AI review analyzer."""

    business_id: str
    product_id: Optional[str] = None


class SegmentRequest(BaseModel):
    """Step 7: customer segmentation."""

    business_id: str
    regenerate: bool = False


class CompetitorEntry(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    category: Optional[str] = Field(default=None, max_length=120)
    price: Optional[float] = Field(default=None, ge=0)
    description: Optional[str] = Field(default=None, max_length=3000)
    offers: Optional[str] = Field(default=None, max_length=1000)
    reviews: Optional[str] = Field(default=None, max_length=3000)


class CompetitorRequest(BaseModel):
    business_id: str
    competitors: List[CompetitorEntry] = Field(min_length=1, max_length=10)


class FestivalRequest(BaseModel):
    business_id: str
    year: Optional[int] = None
    region: Optional[str] = Field(default="All India", max_length=80)


def parse(model, data):
    """Validate `data` against `model`, raising a structured ValidationError."""
    try:
        return model.model_validate(data or {})
    except Exception as exc:  # pydantic.ValidationError
        details = []
        for err in getattr(exc, "errors", lambda: [])():
            details.append(
                {
                    "field": ".".join(str(p) for p in err.get("loc", [])),
                    "message": err.get("msg", "Invalid value"),
                }
            )
        raise ValidationError("Validation failed", details=details or None)
