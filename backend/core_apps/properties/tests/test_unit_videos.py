"""Videos of rented rooms and beds: upload, replay, ownership and details."""

from unittest.mock import patch

import pytest
from rest_framework.test import APIClient

from core_apps.properties.models import PropertyUnitVideo
from core_apps.properties.services.unit_videos import MAX_UNIT_VIDEOS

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


def post(client, listing, key="unit-video-key", **fields):
    return client.post(
        f"/api/v1/properties/{listing.id}/unit-videos/",
        {"video": real_mp4(2), "name": "Room A", "description": "Window side", **fields},
        format="multipart",
        HTTP_IDEMPOTENCY_KEY=key,
    )


def upload_side_effect(file, public_id, **kwargs):
    assert kwargs["resource_type"] == "video"
    return provider(public_id)


def test_owner_uploads_a_unit_video_once_per_key(auth_client, listing):
    with patch("cloudinary.uploader.upload", side_effect=upload_side_effect) as remote:
        first = post(auth_client, listing)
        replay = post(auth_client, listing)
    assert first.status_code == 201, first.content
    assert replay.status_code == 201
    assert remote.call_count == 1
    body = first.json()
    data = body.get("data", body)
    assert data["name"] == "Room A"
    assert data["description"] == "Window side"
    assert data["video_duration"] == 2
    assert data["video"]
    assert PropertyUnitVideo.objects.filter(property=listing).count() == 1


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
    assert PropertyUnitVideo.objects.filter(property=listing).count() == 1


def test_unit_video_count_is_capped(auth_client, listing):
    PropertyUnitVideo.objects.bulk_create(
        [
            PropertyUnitVideo(property=listing, video="v", video_duration=3)
            for _ in range(MAX_UNIT_VIDEOS)
        ]
    )
    with patch("cloudinary.uploader.upload", side_effect=upload_side_effect) as remote:
        response = post(auth_client, listing, key="over-cap")
    assert response.status_code == 400
    remote.assert_not_called()


def test_owner_renames_and_deletes_and_details_list_videos(
    auth_client, another_user, listing
):
    video = PropertyUnitVideo.objects.create(
        property=listing, video="v", video_duration=4, name="Old"
    )
    stranger = APIClient()
    stranger.force_authenticate(user=another_user)
    assert (
        stranger.patch(
            f"/api/v1/properties/unit-videos/{video.id}/", {"name": "X"}, format="json"
        ).status_code
        == 403
    )
    renamed = auth_client.patch(
        f"/api/v1/properties/unit-videos/{video.id}/",
        {"name": "Room B", "description": "Bed by the door"},
        format="json",
    )
    assert renamed.status_code == 200, renamed.content
    video.refresh_from_db()
    assert (video.name, video.description) == ("Room B", "Bed by the door")

    details = auth_client.get(f"/api/v1/properties/{listing.id}/")
    payload = details.json()
    payload = payload.get("data", payload)
    assert [item["id"] for item in payload["unit_videos"]] == [str(video.id)]
    assert payload["unit_videos"][0]["name"] == "Room B"

    assert (
        stranger.delete(f"/api/v1/properties/unit-videos/{video.id}/").status_code
        == 403
    )
    deleted = auth_client.delete(f"/api/v1/properties/unit-videos/{video.id}/")
    assert deleted.status_code == 204
    assert not PropertyUnitVideo.objects.filter(pk=video.pk).exists()
