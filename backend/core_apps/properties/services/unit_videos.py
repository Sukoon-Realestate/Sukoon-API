"""Videos of rented rooms and beds.

Same order as image uploads: reserve under the account/listing locks, upload
to the provider without holding them, then create the row under the locks.
The provider ``public_id`` derives from the request key, so a retry after a
lost response finds the first upload instead of storing a second copy.
"""

import hashlib

import cloudinary
import cloudinary.uploader
from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework.exceptions import PermissionDenied, ValidationError

from core_apps.common.idempotency import IdempotencyConflict, fingerprint
from core_apps.features.models import IdempotencyRecord
from core_apps.users.models import User

from ..listing_media import measured_seconds
from ..models import Property, PropertyUnitVideo
from .image_uploads import UploadPending, _authority

MAX_UNIT_VIDEOS = 20


def _serialize(video):
    from ..serializers import PropertyUnitVideoSerializer

    return PropertyUnitVideoSerializer(video).data


def _operation(property_id):
    return f"property.unit_video.upload:{property_id}"


def upload(*, user, claims, property_obj, key, data):
    """Store one unit video. Returns ``(data, status, replayed)``."""
    video = data["video"]
    digest = fingerprint(
        {
            "name": data.get("name", ""),
            "description": data.get("description", ""),
            "size": video.size,
            "duration_ms": video.sukoon_duration_ms,
        }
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
        if prop.unit_videos.count() >= MAX_UNIT_VIDEOS:
            raise ValidationError(
                {"video": f"A property cannot have more than {MAX_UNIT_VIDEOS} unit videos."}
            )
        public_id = (
            "properties/unit_videos/"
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
        IdempotencyRecord.objects.filter(pk=record.pk, recovery_status="pending").delete()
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
        row = PropertyUnitVideo.objects.create(
            property=prop,
            video=cloudinary.CloudinaryResource(
                public_id=resource["public_id"],
                version=resource.get("version"),
                format=resource.get("format"),
                type="upload",
                resource_type="video",
            ),
            video_duration=measured_seconds(video.sukoon_duration_ms),
            name=data.get("name", ""),
            description=data.get("description", ""),
        )
        stored.response_data = _serialize(row)
        stored.response_status = 201
        stored.result_subject_id = row.id
        stored.recovery_status = "confirmed"
        stored.save()
        return stored.response_data, 201, False


def _locked_video(actor, identity, auth):
    current = User.objects.select_for_update().get(pk=actor.pk)
    video = get_object_or_404(PropertyUnitVideo, id=identity)
    prop = Property.objects.select_for_update().get(pk=video.property_id)
    _authority(current, prop, auth)
    if prop.owner_id != current.pk:
        raise PermissionDenied("You are not the owner of the related property listing.")
    return get_object_or_404(PropertyUnitVideo.objects.select_for_update(), pk=video.pk)


@transaction.atomic
def update_unit_video(actor, identity, payload, *, auth=None):
    from ..serializers import PropertyUnitVideoUpdateSerializer

    video = _locked_video(actor, identity, auth)
    body = PropertyUnitVideoUpdateSerializer(video, data=payload, partial=True)
    body.is_valid(raise_exception=True)
    body.save()
    return _serialize(video)


@transaction.atomic
def delete_unit_video(actor, identity, *, auth=None):
    _locked_video(actor, identity, auth).delete()
