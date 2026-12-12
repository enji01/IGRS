from typing import Literal

from pydantic import BaseModel, Field


class ScreenshotInput(BaseModel):
    asset_id: int
    file_url: str


class AnalyzeRequest(BaseModel):
    submission_id: int
    game_title: str
    description: str
    content_declarations: dict[str, bool] = Field(default_factory=dict)
    screenshots: list[ScreenshotInput] = Field(default_factory=list)


class IndicatorFinding(BaseModel):
    indicator_code: str
    detected: bool
    severity: Literal["none", "mild", "moderate", "strong"]
    confidence_score: float = Field(ge=0.0, le=1.0)
    evidence_asset_ids: list[int] = Field(default_factory=list)
    notes: str


class AnalyzeResponse(BaseModel):
    submission_id: int
    recommended_age_category: Literal["SU", "3+", "7+", "13+", "15+", "18+"]
    overall_confidence: float = Field(ge=0.0, le=1.0)
    ai_model_version: str
    uncertainty_notes: str
    requires_human_review: bool = True
    findings: list[IndicatorFinding] = Field(default_factory=list)
