"""Owner-typed districts: catalog matching and reviewer resolution.

An owner either chooses a maintained district or types one the city catalog
lacks. A typed district waits for the listing's reviewer, who adds it to the
city catalog or links the listing to an existing district. Listing approval
stays closed until that happens, so the catalog never grows from free text
without a person deciding.
"""

from django.db import transaction
from rest_framework.exceptions import PermissionDenied, ValidationError
from core_apps.admin_api.permissions import require_staff_actor
from core_apps.common.idempotency import execute_idempotent, fingerprint
from core_apps.features.services.rental_phase2 import RentalConflict
from ..catalog_labels import _normalized
from ..models import District, Property

REVIEWER_ROLES = {"system_owner", "main_admin", "property_reviewer"}
MAX_NAME = 100


def clean_name(value):
    return " ".join(str(value or "").split())


def _names(item):
    return {_normalized(name) for name in (item.name, item.name_ar, item.name_en) if name}


def catalog_match(city, text, *, active_only=True):
    """Return the city's district whose name or translation equals ``text``."""
    wanted = _normalized(clean_name(text))
    if not city or not wanted:
        return None
    districts = District.objects.filter(city=city)
    if active_only:
        districts = districts.filter(is_active=True)
    for item in districts.order_by("sort_order", "name", "id"):
        if wanted in _names(item):
            return item
    return None


def pending_after_write(instance, catalog, text):
    """Whether a listing write leaves a typed district awaiting review."""
    text = clean_name(text)
    if catalog is not None or not text:
        return False
    if (
        instance is not None
        and instance.district_catalog_id is None
        and text == clean_name(instance.district)
    ):
        # Resubmitting the same text keeps its review state, so editing
        # other fields neither raises nor clears a legacy free-text district.
        return instance.district_pending_review
    return True


def review_state(prop):
    """Admin projection of the listing's district."""
    if prop.district_catalog_id:
        status = "catalog"
    elif prop.district_pending_review:
        status = "pending"
    elif clean_name(prop.district):
        status = "unlisted"
    else:
        status = "none"
    return {
        "status": status,
        "name": prop.district or "",
        "district_id": str(prop.district_catalog.id) if prop.district_catalog_id else "",
        "city_id": str(prop.city.id) if prop.city_id else "",
        "city": prop.city.name if prop.city_id else "",
    }


@transaction.atomic
def resolve(
    property_id,
    *,
    reviewer,
    mode,
    expected_version,
    request_key,
    district_id=None,
    name="",
    auth_claims=None,
):
    """Add the owner's district to the city catalog, or link an existing one."""
    from core_apps.admin_api.services.property_service_parts.get_admin_properties_queryset import (
        _get_property_by_identifier,
    )
    from .moderation import snapshot, version

    reviewer = require_staff_actor(reviewer, REVIEWER_ROLES, lock=True)
    found = _get_property_by_identifier(property_id)
    prop = Property.objects.select_for_update().get(pk=found.pk)
    if prop.owner_id == reviewer.pk:
        raise PermissionDenied("A listing requires independent moderation.")
    if mode not in {"create", "link"}:
        raise ValidationError({"mode": "Choose to add the district or link an existing one."})
    if not expected_version or not request_key:
        raise ValidationError(
            "Review the current listing and retain its version and operation key."
        )

    def apply():
        from core_apps.features.models import RentalAuditEvent

        if fingerprint(snapshot(prop)) != expected_version:
            raise RentalConflict(
                "The listing or evidence changed. Review its current version.",
                code="review_version_changed",
            )
        if prop.retired_at:
            raise RentalConflict(
                "Retired inventory cannot be republished.", code="inventory_retired"
            )
        if not prop.district_pending_review or prop.district_catalog_id:
            raise RentalConflict(
                "This listing has no district awaiting review.",
                code="district_not_pending",
            )
        city = type(prop.city).objects.select_for_update().get(pk=prop.city_id)
        if not city.is_active:
            raise RentalConflict(
                "This city is no longer available. Ask the owner to choose another.",
                code="city_unavailable",
            )
        created = False
        if mode == "link":
            district = (
                District.objects.select_for_update()
                .filter(id=district_id, city=city, is_active=True)
                .first()
                if district_id
                else None
            )
            if district is None:
                raise ValidationError(
                    {"district_id": "Choose an available district in the listing's city."}
                )
        else:
            label = clean_name(name) or clean_name(prop.district)
            if not label or len(label) > MAX_NAME:
                raise ValidationError(
                    {"name": "Enter a district name of at most 100 characters."}
                )
            district = catalog_match(city, label, active_only=False)
            if district is not None and not district.is_active:
                raise ValidationError(
                    {"name": "A disabled district has this name. Enable it or link another district."}
                )
            if district is None:
                district = District.objects.create(city=city, name=label)
                created = True
                _audit_catalog(district, reviewer, prop)
        before = {
            "district": prop.district,
            "district_catalog": None,
            "district_pending_review": True,
        }
        prop.district_catalog = district
        prop.district = district.name
        prop.district_pending_review = False
        prop.save(
            update_fields=[
                "district_catalog",
                "district",
                "district_pending_review",
                "updated_at",
            ]
        )
        RentalAuditEvent.objects.create(
            actor=reviewer,
            subject_kind="property",
            subject_id=prop.id,
            subject_revision=prop.review_revision,
            action="property.district.created" if created else "property.district.linked",
            reason="",
            metadata={
                "before": before,
                "district_id": str(district.id),
                "district": district.name,
                "version": expected_version,
            },
        )
        return (
            {
                "property_id": str(prop.id),
                "district_id": str(district.id),
                "district": district.name,
                "created": created,
                "version": version(prop),
            },
            201 if created else 200,
            None,
        )

    return execute_idempotent(
        user=reviewer,
        operation=f"property.district:{prop.id}",
        key=request_key,
        payload={
            "mode": mode,
            "district_id": str(district_id or ""),
            "name": clean_name(name),
            "expected_version": expected_version,
        },
        request_subject_id=prop.id,
        action=apply,
        auth_claims=auth_claims,
    )


def _audit_catalog(district, reviewer, prop):
    """Record the catalog addition where content editors review catalog history."""
    from core_apps.admin_api.services.content_registry import projection
    from core_apps.common.content_models import ContentEditAudit

    ContentEditAudit.objects.create(
        kind="districts",
        object_id=str(district.id),
        revision=district.revision,
        actor=reviewer,
        reason=f"Approved from the review of listing {prop.id}",
        before={},
        after=projection("districts", district),
    )
