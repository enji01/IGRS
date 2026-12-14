import base64
import binascii
from typing import Literal

from pydantic import BaseModel, Field, model_validator

MAX_DECODED_IMAGE_BYTES = 5 * 1024 * 1024

AgeCategoryCode = Literal["SU", "3+", "7+", "13+", "15+", "18+"]
SeverityLevel = Literal["none", "mild", "moderate", "strong"]
AllowedMimeType = Literal["image/jpeg", "image/png", "image/webp"]


def _matches_image_magic(raw: bytes, mime_type: str) -> bool:
    if mime_type == "image/jpeg":
        return len(raw) >= 3 and raw[:3] == b"\xff\xd8\xff"
    if mime_type == "image/png":
        return len(raw) >= 8 and raw[:8] == b"\x89PNG\r\n\x1a\n"
    if mime_type == "image/webp":
        return len(raw) >= 12 and raw[:4] == b"RIFF" and raw[8:12] == b"WEBP"
    return False


class IndicatorInput(BaseModel):
    code: str
    name: str
    default_min_age_code: AgeCategoryCode | None = None


class ScreenshotInput(BaseModel):
    asset_id: int
    filename: str = ""
    mime_type: AllowedMimeType
    image_base64: str = Field(min_length=8)

    @model_validator(mode="after")
    def validate_image_payload(self) -> "ScreenshotInput":
        payload = self.image_base64
        if payload.startswith("data:") and "," in payload:
            payload = payload.split(",", 1)[1]

        try:
            raw = base64.b64decode(payload, validate=True)
        except (binascii.Error, ValueError) as exc:
            raise ValueError("Screenshot payload must be valid base64 data.") from exc

        if len(raw) == 0 or len(raw) > MAX_DECODED_IMAGE_BYTES:
            raise ValueError("Decoded screenshot image exceeds permitted byte budget.")

        if not _matches_image_magic(raw, self.mime_type):
            raise ValueError(
                f"Screenshot binary header does not match declared mime_type [{self.mime_type}]."
            )

        self.image_base64 = base64.b64encode(raw).decode("ascii")
        return self


class AnalyzeRequest(BaseModel):
    submission_id: int
    game_title: str = Field(min_length=1, max_length=255)
    description: str = Field(default="", max_length=20000)
    changelog: str | None = Field(default=None, max_length=10000)
    additional_notes: str | None = Field(default=None, max_length=10000)
    skipped_asset_types: list[str] = Field(default_factory=list)
    indicator_catalog: list[IndicatorInput] = Field(default_factory=list)
    content_declarations: dict[str, bool] = Field(default_factory=dict)
    declaration_severities: dict[str, SeverityLevel] = Field(default_factory=dict)
    screenshots: list[ScreenshotInput] = Field(default_factory=list, max_length=6)


class IndicatorFinding(BaseModel):
    indicator_code: str
    detected: bool
    severity: SeverityLevel
    confidence_score: float = Field(ge=0.0, le=1.0)
    evidence_asset_ids: list[int] = Field(default_factory=list)
    notes: str


class AnalyzeResponse(BaseModel):
    submission_id: int
    recommended_age_category: AgeCategoryCode
    overall_confidence: float = Field(ge=0.0, le=1.0)
    ai_model_version: str
    ai_provider: str
    uncertainty_notes: str
    requires_human_review: Literal[True] = True
    findings: list[IndicatorFinding] = Field(default_factory=list)
