from fastapi import FastAPI

from app.schemas import AnalyzeRequest, AnalyzeResponse, IndicatorFinding

app = FastAPI(
    title="IGRS AI Pre-Rating Service",
    version="0.1.0",
    description="Async AI Pre-Rating analyzer (Text + Screenshot) for Integrated Game Rating System (IGRS).",
)


@app.get("/health")
def health_check() -> dict[str, str]:
    """Readiness probe for Laravel Queue worker & local verification."""
    return {"status": "ok", "service": "igrs-ai-service", "version": "0.1.0"}


@app.post("/api/v1/analyze", response_model=AnalyzeResponse)
def analyze_submission(payload: AnalyzeRequest) -> AnalyzeResponse:
    """
    Baseline Epik 0 contract endpoint.
    Full Vision/LLM integration and fallback handling are implemented in Epik 2 (E2-S1).
    """
    return AnalyzeResponse(
        submission_id=payload.submission_id,
        recommended_age_category="SU",
        overall_confidence=0.0,
        ai_model_version="baseline-stub-v0",
        uncertainty_notes="Baseline Epik 0 stub: belum menjalankan model Vision/LLM (diimplementasikan pada E2-S1).",
        requires_human_review=True,
        findings=[
            IndicatorFinding(
                indicator_code=code,
                detected=bool(val),
                severity="mild" if val else "none",
                confidence_score=0.0,
                evidence_asset_ids=[],
                notes="Evaluated from developer declaration stub.",
            )
            for code, val in payload.content_declarations.items()
        ],
    )
