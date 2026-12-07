"""Marketing content generation (Step 3, 4, 10).

Builds prompts, calls Gemini, validates and screens the output.
"""
from app.services import gemini_service
from app.utils.errors import ValidationError

TONE_PRESETS = {
    "professional": "Professional, trustworthy and polished brand tone.",
    "friendly": "Warm, friendly and conversational — like a neighbour recommending it.",
    "emotional": "Emotional and nostalgic, evoking home, family and tradition.",
    "festival": "Festive, celebratory and joyful, suited to an Indian festival occasion.",
    "offer": "Urgency-driven limited-time offer tone, exciting but never deceptive.",
    "premium": "Premium, elegant and understated luxury tone.",
}

CONTENT_TYPES = {
    "full": [
        "title",
        "short_description",
        "product_description",
        "unique_selling_points",
        "customer_benefits",
        "instagram_caption",
        "facebook_post",
        "whatsapp_message",
        "hashtags",
        "ad_headlines",
        "call_to_action",
    ],
    "social": [
        "title",
        "instagram_caption",
        "facebook_post",
        "whatsapp_message",
        "hashtags",
        "ad_headlines",
        "call_to_action",
    ],
}

SCHEMA_HINT = {
    "type": "object",
    "properties": {
        "title": {"type": "string"},
        "short_description": {"type": "string"},
        "product_description": {"type": "string"},
        "unique_selling_points": {"type": "array", "items": {"type": "string"}},
        "customer_benefits": {"type": "array", "items": {"type": "string"}},
        "instagram_caption": {"type": "string"},
        "facebook_post": {"type": "string"},
        "whatsapp_message": {"type": "string"},
        "hashtags": {"type": "array", "items": {"type": "string"}},
        "ad_headlines": {"type": "array", "items": {"type": "string"}},
        "call_to_action": {"type": "string"},
    },
    "required": ["title", "product_description", "instagram_caption"],
}


def build_product_prompt(req):
    tone = TONE_PRESETS.get(req.tone, TONE_PRESETS["professional"])
    content_type = "full"

    lines = [
        "You are a marketing copywriter for small homemade-product businesses in India.",
        f"Business category context: {req.product_name}.",
        f"Product name: {req.product_name}.",
    ]
    if req.product_details:
        lines.append(f"Facts supplied by the owner about the product:\n{req.product_details}")
    else:
        lines.append(
            "No extra details were supplied. Write generic but honest copy based only "
            "on the product name, and keep claims minimal."
        )
    lines += [
        f"Preferred language: {req.language}.",
        f"Tone: {tone}",
        "",
        "Produce marketing copy with these keys: "
        + ", ".join(CONTENT_TYPES[content_type]),
        "Guidelines:",
        "- Write in the same language as 'Preferred language'.",
        "- Keep the actual product appearance and ingredients truthful.",
        "- Never invent health, nutritional, organic or certification claims.",
        "- Hashtags: 8-12, mixing broad and niche Indian market tags.",
        "- Ad headlines: 5 short options under 60 characters.",
        "- WhatsApp message: plain text, no markdown, under 600 characters, with an emoji-free CTA line.",
        "- Instagram caption: under 300 characters before the hashtag block.",
        "- unique_selling_points and customer_benefits: 4-5 short bullet strings each.",
        "- call_to_action: one imperative sentence.",
        SAFE_NOTE,
    ]
    return "\n".join(lines)


def generate_product_content(req):
    """Step 3: AI product selling assistant."""
    if not gemini_service.is_configured():
        from app.utils.errors import NotConfiguredError

        raise NotConfiguredError(
            "Gemini API is not configured. Add GEMINI_API_KEY to backend/.env "
            "to enable the AI selling assistant."
        )

    prompt = build_product_prompt(req)
    raw = gemini_service.generate_json(
        prompt,
        system_instruction=(
            "You create accurate, compelling marketing copy for homemade products. "
            + gemini_service.SAFE_CLAIM_NOTE
        ),
        schema_hint=SCHEMA_HINT,
        temperature=0.8,
    )
    cleaned, flagged = gemini_service.screen_claims(raw)

    template = {k: _sample(k) for k in CONTENT_TYPES["full"]}
    result = gemini_service.enforce_schema(cleaned, template)

    # Ensure hashtags are a clean list
    if isinstance(result.get("hashtags"), list):
        result["hashtags"] = [
            h if str(h).startswith("#") else f"#{str(h).strip().replace(' ', '')}"
            for h in result["hashtags"]
            if str(h).strip()
        ][:15]

    return {
        "content": result,
        "content_type": "full",
        "tone": req.tone,
        "language": req.language,
        "flagged_claims_removed": len(flagged),
        "generated_by": "gemini",
    }


def _sample(key):
    return {
        "title": "Product title",
        "short_description": "One line description",
        "product_description": "Product description",
        "unique_selling_points": ["Point"],
        "customer_benefits": ["Benefit"],
        "instagram_caption": "Caption",
        "facebook_post": "Post",
        "whatsapp_message": "Message",
        "hashtags": ["#homemade"],
        "ad_headlines": ["Headline"],
        "call_to_action": "Order now",
    }.get(key, "")


# ---------------------------------------------------------------------
# Step 4: Poster / ad studio
# ---------------------------------------------------------------------
POSTER_TYPES = {
    "social_post": "A social media post promoting this product",
    "discount_banner": "A discount / offer banner",
    "festival_campaign": "A festival campaign creative",
    "product_launch": "A new product launch creative",
    "whatsapp_status": "A WhatsApp status image concept",
    "facebook_ad": "A Facebook advertisement creative",
}


def generate_poster_concept(req):
    """Generate editable poster copy + layout instructions.

    The studio composites the owner's real uploaded photo onto the layout in
    the browser — Gemini only supplies copy and layout direction, so the
    original product appearance is preserved and no fake product image is shown.
    """
    if not gemini_service.is_configured():
        from app.utils.errors import NotConfiguredError

        raise NotConfiguredError(
            "Gemini API is not configured. Add GEMINI_API_KEY to backend/.env "
            "to enable the poster studio."
        )

    tone = TONE_PRESETS.get(req.tone, TONE_PRESETS["friendly"])
    poster_type = POSTER_TYPES.get(req.campaign_type, POSTER_TYPES["social_post"])

    prompt = "\n".join(
        [
            f"Design copy for {poster_type} for a homemade product business.",
            f"Product: {req.product_name}.",
            f"Details supplied by owner: {req.product_details or 'none supplied'}",
            f"Tone: {tone}",
            f"Language: {req.language}",
            f"Template: {req.template}",
            "",
            "Return JSON with keys:",
            "- headline: short bold headline (max 8 words)",
            "- subheadline: supporting line (max 16 words)",
            "- offer: offer text or empty string if none",
            "- cta: call to action button text (max 4 words)",
            "- badge: small corner badge text (max 4 words) or empty string",
            "- background_style: one of 'cream', 'green', 'warm', 'festive', 'minimal'",
            "- accent_color: a hex colour like '#2E7D32'",
            "- layout: one of 'image_top', 'image_center', 'image_left', 'image_right'",
            "- footer: small footer line (business trust line, max 12 words)",
            "- hashtags: array of 6 hashtag strings",
            SAFE_NOTE,
        ]
    )

    raw = gemini_service.generate_json(
        prompt,
        system_instruction="You are a marketing creative director. " + gemini_service.SAFE_CLAIM_NOTE,
        schema_hint={
            "type": "object",
            "properties": {
                "headline": {"type": "string"},
                "subheadline": {"type": "string"},
                "offer": {"type": "string"},
                "cta": {"type": "string"},
                "badge": {"type": "string"},
                "background_style": {"type": "string"},
                "accent_color": {"type": "string"},
                "layout": {"type": "string"},
                "footer": {"type": "string"},
                "hashtags": {"type": "array", "items": {"type": "string"}},
            },
            "required": ["headline", "cta", "layout"],
        },
        temperature=0.75,
    )
    cleaned, flagged = gemini_service.screen_claims(raw)

    defaults = {
        "headline": req.product_name,
        "subheadline": "Homemade with care",
        "offer": "",
        "cta": "Order now",
        "badge": "Homemade",
        "background_style": "cream",
        "accent_color": "#2E7D32",
        "layout": "image_center",
        "footer": "Made fresh in small batches",
        "hashtags": ["#homemade", "#indian", "#smallbusiness"],
    }
    concept = gemini_service.enforce_schema(cleaned, defaults)
    concept["image_note"] = (
        "This creative uses your uploaded product photo as the product image. "
        "No AI-generated product image is shown."
    )

    return {
        "concept": concept,
        "template": req.template,
        "campaign_type": req.campaign_type,
        "flagged_claims_removed": len(flagged),
        "generated_by": "gemini",
    }


# ---------------------------------------------------------------------
# Step 10: WhatsApp / social sharing assistant
# ---------------------------------------------------------------------
SHARE_KINDS = {
    "whatsapp_promo": "A short WhatsApp promotional message for a product",
    "share_link_message": "A message to share a product link",
    "festival_greeting": "A festival greeting that softly promotes the product range",
    "follow_up": "A polite follow-up message to a customer who bought recently",
    "repeat_reminder": "A gentle repeat-purchase reminder",
    "launch_announcement": "A product launch announcement",
    "customer_thanks": "A thank-you message after an order",
}


def generate_share_message(req):
    """Generate a shareable message (Step 10)."""
    if not gemini_service.is_configured():
        from app.utils.errors import NotConfiguredError

        raise NotConfiguredError(
            "Gemini API is not configured. Add GEMINI_API_KEY to backend/.env."
        )

    if req.share_kind not in SHARE_KINDS:
        raise ValidationError(
            f"Unknown share kind. Choose one of: {', '.join(SHARE_KINDS)}"
        )

    prompt = "\n".join(
        [
            f"Write {SHARE_KINDS[req.share_kind]} for a homemade product business.",
            f"Business: {req.business_name or 'a homemade products brand'}.",
            f"Product: {req.product_name or 'our product range'}.",
            f"Extra context: {req.context or 'none'}",
            f"Language: {req.language}",
            f"Tone: {TONE_PRESETS.get(req.tone, TONE_PRESETS['friendly'])}",
            "",
            "Return JSON keys: message (plain text, no markdown, no hashtags inside), "
            "cta_line (one short line), suggested_time (best time to send, e.g. '11:00 AM').",
            "Keep the message under 700 characters. No fake urgency, no false claims.",
            SAFE_NOTE,
        ]
    )

    raw = gemini_service.generate_json(
        prompt,
        system_instruction="You write concise, respectful marketing messages. " + gemini_service.SAFE_CLAIM_NOTE,
        schema_hint={
            "type": "object",
            "properties": {
                "message": {"type": "string"},
                "cta_line": {"type": "string"},
                "suggested_time": {"type": "string"},
            },
            "required": ["message"],
        },
        temperature=0.7,
    )
    cleaned, _ = gemini_service.screen_claims(raw)
    result = gemini_service.enforce_schema(
        cleaned,
        {"message": "", "cta_line": "Order now", "suggested_time": "11:00 AM"},
    )
    return {"share_kind": req.share_kind, **result, "generated_by": "gemini"}


def wa_click_to_chat(phone, message):
    """Build a WhatsApp click-to-chat URL (official wa.me deep link)."""
    digits = "".join(ch for ch in (phone or "") if ch.isdigit())
    if len(digits) == 10:
        digits = "91" + digits
    url = f"https://wa.me/{digits}" if digits else "https://wa.me/"
    if message:
        from urllib.parse import quote

        url += f"?text={quote(message)}"
    return url
