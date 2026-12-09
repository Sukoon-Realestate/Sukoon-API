"""Exchange native Apple authorization codes and revoke grants after account erasure."""

import base64
import hashlib
import logging
from datetime import timedelta

import jwt
import requests
from cryptography.fernet import Fernet, InvalidToken, MultiFernet
from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework.exceptions import APIException, ValidationError

from ..models import AppleAuthorizationGrant

APPLE_ORIGIN = "https://appleid.apple.com"
logger = logging.getLogger(__name__)


class AppleUnavailable(APIException):
    status_code = 503
    default_detail = "Apple sign-in is temporarily unavailable."


def _cipher():
    keys = [settings.SECRET_KEY, *settings.SECRET_KEY_FALLBACKS]
    return MultiFernet([
        Fernet(base64.urlsafe_b64encode(hashlib.sha256(
            ("sokoun-apple-grant-v1:" + key).encode()
        ).digest())) for key in keys
    ])


def _client_secret(client_id):
    key = settings.APPLE_SIGN_IN_PRIVATE_KEY
    key_id = settings.APPLE_SIGN_IN_KEY_ID
    team_id = settings.SOKOUN_APPLE_TEAM_ID
    if not all((key, key_id, team_id)):
        logger.error("Missing server configuration for Sign in with Apple.")
        raise AppleUnavailable()
    now = timezone.now()
    try:
        return jwt.encode(
            {"iss": team_id, "sub": client_id, "aud": APPLE_ORIGIN,
             "iat": now, "exp": now + timedelta(minutes=5)},
            key, algorithm="ES256", headers={"kid": key_id},
        )
    except (ValueError, TypeError, jwt.PyJWTError):
        logger.error("The configured Sign in with Apple signing key is invalid.")
        raise AppleUnavailable() from None


def _post(endpoint, client_id, data):
    data.update(client_id=client_id, client_secret=_client_secret(client_id))
    try:
        return requests.post(
            f"{APPLE_ORIGIN}/auth/{endpoint}", data=data, timeout=5, allow_redirects=False
        )
    except requests.RequestException:
        raise AppleUnavailable() from None


def exchange_code(code, client_id):
    response = _post("token", client_id, {"grant_type": "authorization_code", "code": code})
    try:
        payload = response.json()
    except ValueError:
        raise AppleUnavailable() from None
    if not isinstance(payload, dict):
        raise AppleUnavailable()
    if response.status_code == 400 and payload.get("error") == "invalid_grant":
        raise ValidationError("The Apple sign-in code has expired. Please sign in again.")
    if response.status_code != 200:
        logger.warning("Apple code exchange returned HTTP %s.", response.status_code)
        raise AppleUnavailable()
    if not all(isinstance(payload.get(k), str) and payload[k] for k in ("refresh_token", "id_token")):
        raise AppleUnavailable()
    return payload["refresh_token"], payload["id_token"]


def store_grant(social, client_id, token):
    grant, _ = AppleAuthorizationGrant.objects.get_or_create(
        token_digest=hashlib.sha256(token.encode()).hexdigest(),
        defaults={
            "social_account": social, "client_id": client_id,
            "encrypted_token": _cipher().encrypt(token.encode()).decode(),
        },
    )
    if grant.social_account_id != social.pk or grant.client_id != client_id:
        raise ValidationError("Please authorize Sign in with Apple again.")


def revoke_detached_grants(limit=50):
    """Retry until Apple confirms revocation, then erase the last copy of the token."""
    due = AppleAuthorizationGrant.objects.filter(social_account__isnull=True).filter(
        Q(retry_at__isnull=True) | Q(retry_at__lte=timezone.now())
    )
    revoked = 0
    for identity in list(due.order_by("pk").values_list("pk", flat=True)[:limit]):
        with transaction.atomic():
            grant = due.select_for_update(skip_locked=True).filter(pk=identity).first()
            if grant is None:
                continue
            try:
                token = _cipher().decrypt(grant.encrypted_token.encode()).decode()
                response = _post("revoke", grant.client_id, {
                    "token_type_hint": "refresh_token", "token": token,
                })
                if response.status_code != 200:
                    raise AppleUnavailable()
            except (InvalidToken, AppleUnavailable):
                logger.warning("Apple token revocation pending for grant %s.", grant.pk)
                grant.retry_at = timezone.now() + timedelta(minutes=15)
                grant.save(update_fields=["retry_at"])
                continue
            grant.delete()
            revoked += 1
    return revoked
