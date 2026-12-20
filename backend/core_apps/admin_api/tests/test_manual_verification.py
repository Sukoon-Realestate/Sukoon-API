import pytest
from django.urls import reverse
from unittest.mock import patch
from core_apps.admin_api.models import KYCSubmission

pytestmark = pytest.mark.django_db

def test_manual_verification_records_decision_and_updates_status(api_client, superuser, user):
    api_client.force_authenticate(user=superuser)
    url = reverse("admin-user-manual-verification", kwargs={"user_id": user.id})
    with patch("core_apps.users.services.totp.require_sensitive_access"):
        response = api_client.post(url, {"reason": "Identity checked in person"}, format="json")
    assert response.status_code == 200, response.data
    user.refresh_from_db()
    assert user.is_verified is True
    decision = KYCSubmission.objects.get(profile__user=user)
    assert decision.status == "approved"
    assert decision.reviewer == superuser
    assert decision.notes == "Identity checked in person"
    assert decision.evidence_snapshot == {"method": "manual_admin_no_documents"}
    assert response.data["kycStatus"] == "موثق"
    assert "توثيق يدوي" in response.data["activityLog"][0]["title"]

def test_manual_verification_rejects_unauthorized_or_missing_reason(api_client, superuser, user, another_user):
    url = reverse("admin-user-manual-verification", kwargs={"user_id": user.id})
    api_client.force_authenticate(user=another_user)
    assert api_client.post(url, {"reason": "Identity checked in person"}, format="json").status_code == 403
    api_client.force_authenticate(user=superuser)
    with patch("core_apps.users.services.totp.require_sensitive_access"):
        assert api_client.post(url, {"reason": "short"}, format="json").status_code == 400
    user.refresh_from_db()
    assert not user.is_verified
    assert not KYCSubmission.objects.filter(profile__user=user).exists()

def test_manual_verification_supersedes_pending_without_changing_evidence(api_client, superuser, user):
    from core_apps.profiles.models import Profile
    profile, _ = Profile.objects.get_or_create(user=user)
    prior = KYCSubmission.objects.create(profile=profile, evidence_snapshot={"national_id": "existing"}, evidence_digest="original")
    api_client.force_authenticate(user=superuser)
    url = reverse("admin-user-manual-verification", kwargs={"user_id": user.id})
    with patch("core_apps.users.services.totp.require_sensitive_access"):
        response = api_client.post(url, {"reason": "Verified through an independent meeting"}, format="json")
    assert response.status_code == 200, response.data
    prior.refresh_from_db()
    assert prior.superseded_at is not None
    assert prior.evidence_snapshot == {"national_id": "existing"}
    assert prior.status == "pending"
    with patch("core_apps.users.services.totp.require_sensitive_access"):
        assert api_client.post(url, {"reason": "Verified through an independent meeting"}, format="json").status_code == 400
    assert KYCSubmission.objects.filter(profile=profile).count() == 2
