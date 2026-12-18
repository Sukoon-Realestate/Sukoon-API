"""The listing's one main video, uploaded on its own.

Same order as unit videos: reserve under the account/listing locks, upload to
the provider without holding them, then set the video under the locks. The
provider ``public_id`` derives from the request key, so a retry after a lost
response finds the first upload instead of storing a second copy. Keeping the
file out of the listing save keeps that request small and fast.
"""

import hashlib

import cloudinary
import cloudinary.uploader
from django.db import transaction
from rest_framework.exceptions import ValidationError

from core_apps.common.idempotency import IdempotencyConflict, fingerprint
from core_apps.features.models import IdempotencyRecord
from core_apps.users.models import User

from ..listing_media import measured_seconds
from ..models import Property
from .image_uploads import UploadPending, _authority


def _operation(property_id):
    return f"property.video.upload:{property_id}"


def _serialize(prop):
    return {
        "message": "Video uploaded successfully.",
        "video": prop.video.url if prop.video else None,
        "video_duration": prop.video_duration,
    }


def upload(*, user, claims, property_obj, key, data):
    """Store the main video. Returns ``(data, status, replayed)``."""
    video = data["video"]
    digest = fingerprint(
        {"size": video.size, "duration_ms": video.sukoon_duration_ms}
    )
    operation = _operation(property_obj.id)
    with transaction.atomic():
        current = User.objects.select_for_update(no_key=True).get(pk=user.pk)
        prop = Property.objects.select_for_update().get(pk=property_obj.pk)
        _authority(current, prop, claims)
        record = IdempotencyRecord.objects.filter(
            user=current, operation=operation, request_key=key
        ).first()
        if record:
            if record.fingerprint != digest:
                raise IdempotencyConflict()
            if record.recovery_status == "confirmed":
                return record.response_data, record.response_status, True
            raise UploadPending()
        public_id = (
            "properties/videos/"
            + hashlib.sha256(f"{current.pk}:{operation}:{key}".encode()).hexdigest()
        )
        record = IdempotencyRecord.objects.create(
            user=current,
            operation=operation,
            request_key=key,
            fingerprint=digest,
            request_subject_id=prop.id,
            recovery_status="pending",
            response_status=503,
            response_data={"public_id": public_id},
        )
    try:
        video.seek(0)
        resource = cloudinary.uploader.upload(
            video,
            public_id=public_id,
            resource_type="video",
            overwrite=False,
            unique_filename=False,
            timeout=300,
        )
    except Exception:
        # The key names the provider resource, so retrying is safe.
        IdempotencyRecord.objects.filter(
            pk=record.pk, recovery_status="pending"
        ).delete()
        raise UploadPending()
    with transaction.atomic():
        current = User.objects.select_for_update(no_key=True).get(pk=user.pk)
        prop = Property.objects.select_for_update().get(pk=property_obj.pk)
        stored = IdempotencyRecord.objects.select_for_update().get(pk=record.pk)
        _authority(current, prop, claims)
        if stored.recovery_status == "confirmed":
            return stored.response_data, stored.response_status, True
        if resource.get("public_id") != public_id:
            raise UploadPending()
        prop.video = cloudinary.CloudinaryResource(
            public_id=resource["public_id"],
            version=resource.get("version"),
            format=resource.get("format"),
            type="upload",
            resource_type="video",
        )
        prop.video_duration = measured_seconds(video.sukoon_duration_ms)
        prop.save(update_fields=["video", "video_duration", "updated_at"])
        stored.response_data = _serialize(prop)
        stored.response_status = 201
        stored.result_subject_id = prop.id
        stored.recovery_status = "confirmed"
        stored.save()
        return stored.response_data, 201, False


@transaction.atomic
def remove(*, user, claims, property_obj):
    current = User.objects.select_for_update(no_key=True).get(pk=user.pk)
    prop = Property.objects.select_for_update().get(pk=property_obj.pk)
    _authority(current, prop, claims)
    if not prop.video:
        raise ValidationError({"video": "This listing has no video."})
    prop.video = None
    prop.video_duration = None
    prop.save(update_fields=["video", "video_duration", "updated_at"])
