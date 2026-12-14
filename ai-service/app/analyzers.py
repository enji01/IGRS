import json
import re
from typing import Any

import httpx

from app.config import Settings
from app.schemas import (
    AgeCategoryCode,
    AnalyzeRequest,
    AnalyzeResponse,
    IndicatorFinding,
    SeverityLevel,
)


class ExternalProviderError(RuntimeError):
    """Raised when an upstream Vision/LLM provider fails, times out, or emits invalid JSON."""


AGE_ORDER: list[AgeCategoryCode] = ["SU", "3+", "7+", "13+", "15+", "18+"]
SEVERITY_ORDER: list[SeverityLevel] = ["none", "mild", "moderate", "strong"]

INDICATOR_RULES: dict[str, dict[str, Any]] = {
    "violence": {
        "keywords": ["kekerasan", "pertarungan", "senjata", "bunuh", "pedang", "perang", "combat", "weapon", "fight", "violence"],
        "default_age": "13+",
    },
    "blood_gore": {
        "keywords": ["darah", "luka", "mutilasi", "gore", "blood", "brutal"],
        "default_age": "15+",
    },
    "strong_language": {
        "keywords": ["bahasa kasar", "umpatan", "makian", "profanity", "swear", "kasar"],
        "default_age": "13+",
    },
    "horror_fear": {
        "keywords": ["horor", "mencekam", "jumpscare", "hantu", "horror", "terror", "seram"],
        "default_age": "13+",
    },
    "sexual_content": {
        "keywords": ["seksual", "ketelanjangan", "dewasa", "nudity", "sexual", "erotic"],
        "default_age": "18+",
    },
    "gambling": {
        "keywords": ["judi", "perjudian", "kasino", "taruhan", "gambling", "casino", "betting", "slot"],
        "default_age": "18+",
    },
    "drugs_tobacco_alcohol": {
        "keywords": ["rokok", "alkohol", "narkotika", "narkoba", "alcohol", "drugs", "smoking", "tobacco"],
        "default_age": "15+",
    },
    "online_interaction_iap": {
        "keywords": ["daring", "multiplayer", "obrolan", "chat", "pembelian dalam", "microtransaction", "iap", "online"],
        "default_age": "7+",
    },
}


def _max_age(a: AgeCategoryCode, b: AgeCategoryCode) -> AgeCategoryCode:
    return a if AGE_ORDER.index(a) >= AGE_ORDER.index(b) else b


def _max_severity(a: SeverityLevel, b: SeverityLevel) -> SeverityLevel:
    return a if SEVERITY_ORDER.index(a) >= SEVERITY_ORDER.index(b) else b


def _skip_label(skipped: str) -> str:
    labels = {
        "video": "video gameplay/trailer",
        "audio": "audio/voiceover",
        "document": "dokumen pendukung PDF",
        "oversized_screenshot": "sebagian screenshot melebihi batas payload",
    }
    return labels.get(skipped, skipped)


class HeuristicAnalyzer:
    """Deterministic offline analyzer over IGRS text metadata, declarations, and validated screenshots."""

    async def analyze(self, payload: AnalyzeRequest, settings: Settings) -> AnalyzeResponse:
        corpus = " ".join(
            part for part in [
                payload.game_title,
                payload.description,
                payload.changelog or "",
                payload.additional_notes or "",
            ]
            if part
        ).lower()

        screenshot_ids = [item.asset_id for item in payload.screenshots]
        catalog_by_code = {item.code: item for item in payload.indicator_catalog}
        all_codes = list(
            dict.fromkeys(
                [
                    *catalog_by_code.keys(),
                    *payload.content_declarations.keys(),
                    *INDICATOR_RULES.keys(),
                ]
            )
        )

        recommended_age: AgeCategoryCode = "SU"
        findings: list[IndicatorFinding] = []
        confidence_samples: list[float] = []

        for code in all_codes:
            rule = INDICATOR_RULES.get(code, {"keywords": [], "default_age": "13+"})
            keywords: list[str] = rule["keywords"]
            matched_keywords = [
                kw for kw in keywords if re.search(rf"\b{re.escape(kw)}\b", corpus)
            ]
            declared = bool(payload.content_declarations.get(code, False))
            declared_sev: SeverityLevel = payload.declaration_severities.get(code, "none")

            detected = declared or len(matched_keywords) > 0
            inferred_sev: SeverityLevel = "none"
            if len(matched_keywords) >= 2:
                inferred_sev = "moderate"
            elif len(matched_keywords) == 1:
                inferred_sev = "mild"

            final_sev = _max_severity(declared_sev, inferred_sev) if detected else "none"
            if detected and final_sev == "none":
                final_sev = "mild"

            if detected:
                base_age = (
                    catalog_by_code[code].default_min_age_code
                    if code in catalog_by_code and catalog_by_code[code].default_min_age_code
                    else rule["default_age"]
                )
                effective_age: AgeCategoryCode = base_age
                if final_sev == "strong" and AGE_ORDER.index(base_age) < AGE_ORDER.index("15+"):
                    effective_age = "15+"
                recommended_age = _max_age(recommended_age, effective_age)

                if declared and matched_keywords:
                    conf = 0.88
                elif matched_keywords:
                    conf = 0.78
                else:
                    conf = 0.72
                evidence_ids = screenshot_ids[:2] if screenshot_ids else []
                reason_parts = []
                if declared:
                    reason_parts.append(f"dideklarasikan developer ({declared_sev})")
                if matched_keywords:
                    reason_parts.append(f"terdeteksi kata kunci teks ({', '.join(matched_keywords[:3])})")
                if evidence_ids:
                    reason_parts.append("ditautkan ke screenshot untuk verifikasi visual evaluator")
                notes = f"Indikator {code} terdeteksi: " + "; ".join(reason_parts) + "."
            else:
                conf = 0.84 if screenshot_ids else 0.70
                evidence_ids = []
                notes = f"Tidak ada sinyal teks maupun deklarasi positif untuk indikator {code}."

            confidence_samples.append(conf)
            findings.append(
                IndicatorFinding(
                    indicator_code=code,
                    detected=detected,
                    severity=final_sev,
                    confidence_score=round(conf, 3),
                    evidence_asset_ids=evidence_ids,
                    notes=notes,
                )
            )

        if not screenshot_ids:
            overall_conf = 0.62
        else:
            avg_conf = sum(confidence_samples) / len(confidence_samples) if confidence_samples else 0.75
            overall_conf = round(min(0.92, max(0.65, avg_conf)), 3)

        notes_parts = [
            "Hasil AI Pre-Rating bersifat rekomendasi awal dan wajib diverifikasi Evaluator (RULE-01)."
        ]
        if payload.skipped_asset_types:
            skipped_desc = ", ".join(_skip_label(item) for item in dict.fromkeys(payload.skipped_asset_types))
            notes_parts.append(
                f"Aset berikut tidak dianalisis oleh AI pada MVP dan perlu tinjauan manual: {skipped_desc}."
            )
        if not screenshot_ids:
            notes_parts.append("Tidak ada screenshot valid dalam payload sehingga analisis hanya mengandalkan teks.")

        return AnalyzeResponse(
            submission_id=payload.submission_id,
            recommended_age_category=recommended_age,
            overall_confidence=overall_conf,
            ai_model_version=settings.ai_model_version,
            ai_provider="heuristic",
            uncertainty_notes=" ".join(notes_parts),
            requires_human_review=True,
            findings=findings,
        )


def _build_system_prompt(payload: AnalyzeRequest) -> str:
    return json.dumps(
        {
            "task": "Evaluate Indonesian IGRS age classification pre-rating from game text and screenshots.",
            "allowed_categories": AGE_ORDER,
            "allowed_severities": SEVERITY_ORDER,
            "submission": {
                "submission_id": payload.submission_id,
                "game_title": payload.game_title,
                "description": payload.description,
                "changelog": payload.changelog,
                "additional_notes": payload.additional_notes,
                "skipped_asset_types": payload.skipped_asset_types,
                "indicator_catalog": [item.model_dump() for item in payload.indicator_catalog],
                "content_declarations": payload.content_declarations,
                "declaration_severities": payload.declaration_severities,
                "screenshot_asset_ids": [s.asset_id for s in payload.screenshots],
            },
            "rules": [
                "Return strict JSON matching AnalyzeResponse schema.",
                "requires_human_review MUST be true.",
                "evidence_asset_ids may only contain asset IDs from screenshot_asset_ids.",
                "Mention any skipped_asset_types in uncertainty_notes.",
            ],
        },
        ensure_ascii=False,
    )


def _validate_external_response(
    parsed: dict[str, Any],
    payload: AnalyzeRequest,
    provider: str,
    model: str,
) -> AnalyzeResponse:
    valid_screenshot_ids = {shot.asset_id for shot in payload.screenshots}
    parsed["submission_id"] = payload.submission_id
    parsed["ai_provider"] = provider
    parsed["ai_model_version"] = model
    parsed["requires_human_review"] = True

    validated = AnalyzeResponse.model_validate(parsed)
    deduped: list[IndicatorFinding] = []
    seen_codes: set[str] = set()
    for finding in validated.findings:
        if finding.indicator_code in seen_codes:
            continue
        seen_codes.add(finding.indicator_code)
        filtered_evidence = [
            asset_id for asset_id in finding.evidence_asset_ids if asset_id in valid_screenshot_ids
        ]
        deduped.append(finding.model_copy(update={"evidence_asset_ids": filtered_evidence}))

    return validated.model_copy(update={"findings": deduped})


class GeminiAnalyzer:
    """Async Gemini Vision + Text structured JSON analyzer."""

    async def analyze(self, payload: AnalyzeRequest, settings: Settings) -> AnalyzeResponse:
        if not settings.ai_api_key:
            raise ExternalProviderError("AI_API_KEY is not configured for Gemini provider.")

        model = settings.ai_model_version or "gemini-2.5-flash"
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        parts: list[dict[str, Any]] = [{"text": _build_system_prompt(payload)}]
        for shot in payload.screenshots:
            parts.append(
                {
                    "inlineData": {
                        "mimeType": shot.mime_type,
                        "data": shot.image_base64,
                    }
                }
            )

        request_body = {
            "contents": [{"role": "user", "parts": parts}],
            "generationConfig": {"responseMimeType": "application/json", "temperature": 0.1},
        }

        try:
            async with httpx.AsyncClient(timeout=settings.ai_request_timeout_seconds) as client:
                response = await client.post(
                    url,
                    headers={"x-goog-api-key": settings.ai_api_key},
                    json=request_body,
                )
                response.raise_for_status()
                raw = response.json()
        except (httpx.HTTPError, ValueError) as exc:
            raise ExternalProviderError("Gemini API request failed.") from exc

        try:
            text_json = raw["candidates"][0]["content"]["parts"][0]["text"]
            parsed = json.loads(text_json)
            if not isinstance(parsed, dict):
                raise TypeError("Expected JSON object.")
            return _validate_external_response(parsed, payload, "gemini", model)
        except (KeyError, IndexError, TypeError, ValueError) as exc:
            raise ExternalProviderError("Gemini API returned invalid structured schema.") from exc


class OpenAiAnalyzer:
    """Async OpenAI Vision + Text structured JSON analyzer."""

    async def analyze(self, payload: AnalyzeRequest, settings: Settings) -> AnalyzeResponse:
        if not settings.ai_api_key:
            raise ExternalProviderError("AI_API_KEY is not configured for OpenAI provider.")

        model = settings.ai_model_version or "gpt-4o-mini"
        content: list[dict[str, Any]] = [{"type": "text", "text": _build_system_prompt(payload)}]
        for shot in payload.screenshots:
            content.append(
                {
                    "type": "image_url",
                    "image_url": {"url": f"data:{shot.mime_type};base64,{shot.image_base64}"},
                }
            )

        request_body = {
            "model": model,
            "temperature": 0.1,
            "response_format": {"type": "json_object"},
            "messages": [{"role": "user", "content": content}],
        }

        try:
            async with httpx.AsyncClient(timeout=settings.ai_request_timeout_seconds) as client:
                response = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {settings.ai_api_key}"},
                    json=request_body,
                )
                response.raise_for_status()
                raw = response.json()
        except (httpx.HTTPError, ValueError) as exc:
            raise ExternalProviderError("OpenAI API request failed.") from exc

        try:
            text_json = raw["choices"][0]["message"]["content"]
            parsed = json.loads(text_json)
            if not isinstance(parsed, dict):
                raise TypeError("Expected JSON object.")
            return _validate_external_response(parsed, payload, "openai", model)
        except (KeyError, IndexError, TypeError, ValueError) as exc:
            raise ExternalProviderError("OpenAI API returned invalid structured schema.") from exc


def resolve_analyzer(provider: str) -> HeuristicAnalyzer | GeminiAnalyzer | OpenAiAnalyzer:
    normalized = provider.strip().lower()
    if normalized == "gemini":
        return GeminiAnalyzer()
    if normalized == "openai":
        return OpenAiAnalyzer()
    return HeuristicAnalyzer()
