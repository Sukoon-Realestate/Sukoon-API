"""The listing's main video has its own endpoint: upload, replay, remove."""

from unittest.mock import patch

import pytest
from rest_framework.test import APIClient

from .media_samples import real_mp4
from .test_discovery_fixes import listing  # noqa: F401

pytestmark = pytest.mark.django_db


def provider(public_id, **_):
    return {
        "public_id": public_id,
        "resource_type": "video",
        "format": "mp4",
        "version": 1,
    }


def upload_side_effect(file, public_id, **kwargs):
    assert kwargs["resource_type"] == "video"
    return provider(public_id)


def post(client, listing, key="main-video-key"):
    return client.post(
        f"/api/v1/properties/{listing.id}/video/",
        {"video": real_mp4(2)},
        format="multipart",
        HTTP_IDEMPOTENCY_KEY=key,
    )


def test_owner_uploads_the_main_video_once_per_key(auth_client, listing):
    with patch("cloudinary.uploader.upload", side_effect=upload_side_effect) as remote:
        first = post(auth_client, listing)
        replay = post(auth_client, listing)
    assert first.status_code == 201, first.content
    assert replay.status_code == 201
    assert remote.call_count == 1
    listing.refresh_from_db()
    assert listing.video
    assert listing.video_duration == 2


def test_only_the_owner_uploads(another_user, listing):
    client = APIClient()
    client.force_authenticate(user=another_user)
    with patch("cloudinary.uploader.upload", side_effect=upload_side_effect) as remote:
        response = post(client, listing)
    assert response.status_code == 403
    remote.assert_not_called()


def test_a_failed_provider_upload_can_be_retried(auth_client, listing):
    with patch("cloudinary.uploader.upload", side_effect=TimeoutError):
        failed = post(auth_client, listing)
    assert failed.status_code == 503
    with patch("cloudinary.uploader.upload", side_effect=upload_side_effect):
        retried = post(auth_client, listing)
    assert retried.status_code == 201


def test_owner_removes_the_main_video(auth_client, listing):
    with patch("cloudinary.uploader.upload", side_effect=upload_side_effect):
        assert post(auth_client, listing).status_code == 201
    removed = auth_client.delete(f"/api/v1/properties/{listing.id}/video/")
    assert removed.status_code == 204
    listing.refresh_from_db()
    assert not listing.video
    assert listing.video_duration is None
    again = auth_client.delete(f"/api/v1/properties/{listing.id}/video/")
    assert again.status_code == 400
