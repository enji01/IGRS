import hmac
from typing import Annotated

from fastapi import Depends, Header, HTTPException, status

from app.config import Settings, get_settings


def require_internal_service_token(
    settings: Annotated[Settings, Depends(get_settings)],
    x_internal_service_token: Annotated[str | None, Header(alias="X-Internal-Service-Token")] = None,
) -> None:
    """Reject missing, empty, or mismatched internal shared-secret tokens in constant time."""
    expected = settings.internal_service_token
    if not expected or not x_internal_service_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing internal service token.",
        )

    is_valid = hmac.compare_digest(
        x_internal_service_token.encode("utf-8"),
        expected.encode("utf-8"),
    )
    if not is_valid:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing internal service token.",
        )
