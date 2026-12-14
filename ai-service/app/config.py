import os
from dataclasses import dataclass
from functools import lru_cache


@dataclass(frozen=True)
class Settings:
    ai_provider: str
    ai_model_version: str
    ai_api_key: str
    ai_request_timeout_seconds: int
    ai_max_body_bytes: int
    internal_service_token: str


@lru_cache
def get_settings() -> Settings:
    """Load runtime AI service configuration from environment variables."""
    provider = os.getenv("AI_PROVIDER", "heuristic").strip().lower() or "heuristic"
    default_model = {
        "heuristic": "igrs-heuristic-v1",
        "gemini": "gemini-2.5-flash",
        "openai": "gpt-4o-mini",
    }.get(provider, "igrs-heuristic-v1")

    timeout_raw = os.getenv("AI_REQUEST_TIMEOUT_SECONDS", "30").strip()
    max_body_raw = os.getenv("AI_MAX_BODY_BYTES", "16777216").strip()

    try:
        timeout = max(1, int(timeout_raw))
    except ValueError:
        timeout = 30

    try:
        max_body = max(128, int(max_body_raw))
    except ValueError:
        max_body = 16777216

    return Settings(
        ai_provider=provider,
        ai_model_version=os.getenv("AI_MODEL_VERSION", default_model).strip() or default_model,
        ai_api_key=os.getenv("AI_API_KEY", "").strip(),
        ai_request_timeout_seconds=timeout,
        ai_max_body_bytes=max_body,
        internal_service_token=os.getenv("INTERNAL_SERVICE_TOKEN", ""),
    )
