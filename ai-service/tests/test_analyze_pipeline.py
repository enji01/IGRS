import base64
from unittest.mock import AsyncMock, MagicMock

import httpx
from fastapi.testclient import TestClient

from app.config import get_settings
from app.main import app

PNG_1X1_BYTES = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\rIDATx\x9cc\xf8\xcf\xc0\x00\x00\x03\x01\x01\x00"
    b"\xc9\xfe\x92\xef\x00\x00\x00\x00IEND\xaeB`\x82"
)
PNG_1X1_B64 = base64.b64encode(PNG_1X1_BYTES).decode("ascii")


def _sample_payload() -> dict:
    return {
        "submission_id": 42,
        "game_title": "Shadow Arena Nusantara",
        "description": "Game pertarungan aksi dengan adegan kekerasan sedang dan darah ringan.",
        "changelog": "Rilis awal v1.0.0",
        "additional_notes": "Terdapat cutscene pertempuran.",
        "skipped_asset_types": ["video", "document"],
        "indicator_catalog": [
            {"code": "violence", "name": "Kekerasan", "default_min_age_code": "13+"},
            {"code": "blood_gore", "name": "Darah", "default_min_age_code": "15+"},
            {"code": "gambling", "name": "Perjudian", "default_min_age_code": "18+"},
        ],
        "content_declarations": {
            "violence": True,
            "blood_gore": True,
            "gambling": False,
        },
        "declaration_severities": {
            "violence": "moderate",
            "blood_gore": "mild",
            "gambling": "none",
        },
        "screenshots": [
            {
                "asset_id": 101,
                "filename": "combat.png",
                "mime_type": "image/png",
                "image_base64": PNG_1X1_B64,
            }
        ],
    }


def test_analyze_rejects_missing_wrong_or_unconfigured_token(monkeypatch) -> None:
    get_settings.cache_clear()
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "super-secret-internal-token")
    client = TestClient(app)

    assert client.post("/api/v1/analyze", json=_sample_payload()).status_code == 401
    assert (
        client.post(
            "/api/v1/analyze",
            json=_sample_payload(),
            headers={"X-Internal-Service-Token": "wrong-token"},
        ).status_code
        == 401
    )

    get_settings.cache_clear()
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "")
    assert (
        client.post(
            "/api/v1/analyze",
            json=_sample_payload(),
            headers={"X-Internal-Service-Token": ""},
        ).status_code
        == 401
    )
    get_settings.cache_clear()


def test_analyze_rejects_spoofed_image_mime_and_oversized_body(monkeypatch) -> None:
    get_settings.cache_clear()
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "test-secret")
    client = TestClient(app)

    spoofed_payload = _sample_payload()
    spoofed_payload["screenshots"][0]["mime_type"] = "image/jpeg"  # PNG bytes disguised as JPEG

    response = client.post(
        "/api/v1/analyze",
        json=spoofed_payload,
        headers={"X-Internal-Service-Token": "test-secret"},
    )
    assert response.status_code == 422

    monkeypatch.setenv("AI_MAX_BODY_BYTES", "200")
    get_settings.cache_clear()
    too_large = client.post(
        "/api/v1/analyze",
        json=_sample_payload(),
        headers={"X-Internal-Service-Token": "test-secret"},
    )
    assert too_large.status_code == 413
    get_settings.cache_clear()


def test_analyze_heuristic_returns_evidence_confidence_and_skipped_media_notes(monkeypatch) -> None:
    get_settings.cache_clear()
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "test-secret")
    monkeypatch.setenv("AI_PROVIDER", "heuristic")
    client = TestClient(app)

    response = client.post(
        "/api/v1/analyze",
        json=_sample_payload(),
        headers={"X-Internal-Service-Token": "test-secret"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["submission_id"] == 42
    assert body["ai_provider"] == "heuristic"
    assert body["requires_human_review"] is True
    assert body["recommended_age_category"] in {"13+", "15+"}
    assert 0.0 < body["overall_confidence"] <= 1.0
    assert "video" in body["uncertainty_notes"].lower()
    assert "dokumen" in body["uncertainty_notes"].lower()

    violence_finding = next(f for f in body["findings"] if f["indicator_code"] == "violence")
    assert violence_finding["detected"] is True
    assert 101 in violence_finding["evidence_asset_ids"]
    get_settings.cache_clear()


def test_analyze_gemini_and_openai_adapters_handle_success_and_503_failure(monkeypatch) -> None:
    get_settings.cache_clear()
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "test-secret")
    monkeypatch.setenv("AI_PROVIDER", "gemini")
    monkeypatch.setenv("AI_API_KEY", "")
    client = TestClient(app)

    missing_key = client.post(
        "/api/v1/analyze",
        json=_sample_payload(),
        headers={"X-Internal-Service-Token": "test-secret"},
    )
    assert missing_key.status_code == 503

    monkeypatch.setenv("AI_API_KEY", "fake-gemini-key")
    get_settings.cache_clear()

    structured_result = {
        "submission_id": 42,
        "recommended_age_category": "15+",
        "overall_confidence": 0.88,
        "ai_model_version": "gemini-2.5-flash",
        "ai_provider": "gemini",
        "uncertainty_notes": "Video belum dianalisis AI.",
        "requires_human_review": True,
        "findings": [
            {
                "indicator_code": "blood_gore",
                "detected": True,
                "severity": "mild",
                "confidence_score": 0.87,
                "evidence_asset_ids": [101],
                "notes": "Darah ringan terdeteksi pada deskripsi dan screenshot.",
            }
        ],
    }

    import json

    mock_http_response = MagicMock()
    mock_http_response.status_code = 200
    mock_http_response.raise_for_status = MagicMock()
    mock_http_response.json.return_value = {
        "candidates": [
            {"content": {"parts": [{"text": json.dumps(structured_result)}]}}
        ]
    }

    mock_post = AsyncMock(return_value=mock_http_response)
    monkeypatch.setattr(httpx.AsyncClient, "post", mock_post)

    ok_resp = client.post(
        "/api/v1/analyze",
        json=_sample_payload(),
        headers={"X-Internal-Service-Token": "test-secret"},
    )
    assert ok_resp.status_code == 200
    assert ok_resp.json()["recommended_age_category"] == "15+"
    assert ok_resp.json()["ai_provider"] == "gemini"
    assert mock_post.await_count == 1
    sent_url = mock_post.await_args.args[0]
    sent_headers = mock_post.await_args.kwargs["headers"]
    assert "key=" not in sent_url
    assert sent_headers["x-goog-api-key"] == "fake-gemini-key"

    # Gemini upstream timeout -> 503 so Laravel retries
    monkeypatch.setattr(httpx.AsyncClient, "post", AsyncMock(side_effect=httpx.TimeoutException("timeout")))
    assert (
        client.post(
            "/api/v1/analyze",
            json=_sample_payload(),
            headers={"X-Internal-Service-Token": "test-secret"},
        ).status_code
        == 503
    )

    # OpenAI adapter: dedupes findings, strips foreign asset IDs, and handles malformed JSON -> 503
    get_settings.cache_clear()
    monkeypatch.setenv("AI_PROVIDER", "openai")
    monkeypatch.setenv("AI_MODEL_VERSION", "gpt-4o-mini")
    monkeypatch.setenv("AI_API_KEY", "fake-openai-key")
    openai_payload = {
        "submission_id": 42,
        "recommended_age_category": "13+",
        "overall_confidence": 0.81,
        "ai_model_version": "spoofed-model",
        "ai_provider": "openai",
        "uncertainty_notes": "Video trailer belum dianalisis.",
        "requires_human_review": True,
        "findings": [
            {
                "indicator_code": "violence",
                "detected": True,
                "severity": "moderate",
                "confidence_score": 0.81,
                "evidence_asset_ids": [101, 99999],
                "notes": "Pertarungan pedang.",
            },
            {
                "indicator_code": "violence",
                "detected": True,
                "severity": "strong",
                "confidence_score": 0.99,
                "evidence_asset_ids": [101],
                "notes": "Duplikat.",
            },
        ],
    }
    mock_openai_resp = MagicMock()
    mock_openai_resp.status_code = 200
    mock_openai_resp.raise_for_status = MagicMock()
    mock_openai_resp.json.return_value = {
        "choices": [{"message": {"content": json.dumps(openai_payload)}}]
    }
    monkeypatch.setattr(httpx.AsyncClient, "post", AsyncMock(return_value=mock_openai_resp))
    openai_ok = client.post(
        "/api/v1/analyze",
        json=_sample_payload(),
        headers={"X-Internal-Service-Token": "test-secret"},
    )
    assert openai_ok.status_code == 200
    openai_body = openai_ok.json()
    assert openai_body["ai_provider"] == "openai"
    assert openai_body["ai_model_version"] == "gpt-4o-mini"
    assert len(openai_body["findings"]) == 1
    assert openai_body["findings"][0]["evidence_asset_ids"] == [101]

    # Malformed OpenAI JSON -> 503
    mock_openai_resp.json.return_value = {"choices": [{"message": {"content": "{not-json"}}]}
    assert (
        client.post(
            "/api/v1/analyze",
            json=_sample_payload(),
            headers={"X-Internal-Service-Token": "test-secret"},
        ).status_code
        == 503
    )
    get_settings.cache_clear()


def test_heuristic_word_boundary_prevents_false_positive_substrings(monkeypatch) -> None:
    get_settings.cache_clear()
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "test-secret")
    monkeypatch.setenv("AI_PROVIDER", "heuristic")
    client = TestClient(app)

    payload = _sample_payload()
    payload["game_title"] = "Persiapan Petualangan Setiap Hari"
    payload["description"] = "Menyiapkan alat berkebun untuk anak dan keluarga di halaman."
    payload["content_declarations"] = {"online_interaction_iap": False}
    payload["declaration_severities"] = {"online_interaction_iap": "none"}

    resp = client.post(
        "/api/v1/analyze",
        json=payload,
        headers={"X-Internal-Service-Token": "test-secret"},
    )
    assert resp.status_code == 200
    body = resp.json()
    iap_finding = next(f for f in body["findings"] if f["indicator_code"] == "online_interaction_iap")
    assert iap_finding["detected"] is False
    assert body["recommended_age_category"] == "SU"
    get_settings.cache_clear()
