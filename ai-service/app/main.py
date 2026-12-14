from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException, Request, Response, status
from fastapi.responses import JSONResponse

from app.analyzers import ExternalProviderError, resolve_analyzer
from app.auth import require_internal_service_token
from app.config import Settings, get_settings
from app.schemas import AnalyzeRequest, AnalyzeResponse

app = FastAPI(
    title="IGRS AI Pre-Rating Service",
    version="0.2.0",
    description="Async AI Pre-Rating analyzer (Text + Screenshot) for Integrated Game Rating System (IGRS).",
)


@app.middleware("http")
async def enforce_max_body_size(request: Request, call_next) -> Response:
    """Abort oversized HTTP payloads incrementally before buffering unbounded streams."""
    max_bytes = get_settings().ai_max_body_bytes
    content_length = request.headers.get("content-length")
    if content_length is not None:
        try:
            if int(content_length) > max_bytes:
                return JSONResponse(
                    status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                    content={"detail": "Request payload exceeds maximum allowed byte budget."},
                )
        except ValueError:
            pass

    total_bytes = 0
    chunks: list[bytes] = []
    async for chunk in request.stream():
        total_bytes += len(chunk)
        if total_bytes > max_bytes:
            return JSONResponse(
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                content={"detail": "Request payload exceeds maximum allowed byte budget."},
            )
        chunks.append(chunk)

    request._body = b"".join(chunks)
    return await call_next(request)


@app.get("/health")
def health_check() -> dict[str, str]:
    """Readiness probe for Laravel Queue worker & local verification."""
    settings = get_settings()
    return {
        "status": "ok",
        "service": "igrs-ai-service",
        "version": "0.2.0",
        "provider": settings.ai_provider,
    }


@app.post(
    "/api/v1/analyze",
    response_model=AnalyzeResponse,
    dependencies=[Depends(require_internal_service_token)],
)
async def analyze_submission(
    payload: AnalyzeRequest,
    settings: Annotated[Settings, Depends(get_settings)],
) -> AnalyzeResponse:
    """Analyze game text, content declarations, and base64 screenshots for IGRS pre-rating."""
    analyzer = resolve_analyzer(settings.ai_provider)
    try:
        return await analyzer.analyze(payload, settings)
    except ExternalProviderError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
