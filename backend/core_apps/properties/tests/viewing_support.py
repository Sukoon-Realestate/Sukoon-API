"""Use the reviewed visit version and a distinct response intention in HTTP tests."""

from uuid import uuid4


def add_viewing_date(prop, days=3, start="17:00", end="19:00"):
    """Give a listing one upcoming owner viewing window (publication gate)."""
    from datetime import datetime, timedelta
    from django.utils import timezone
    from core_apps.properties.models import OwnerAvailabilitySlot

    return OwnerAvailabilitySlot.objects.create(
        property=prop,
        owner=prop.owner,
        date=timezone.localdate() + timedelta(days=days),
        time=datetime.strptime(start, "%H:%M").time(),
        end_time=datetime.strptime(end, "%H:%M").time(),
    )


def response_body(revision, **values):
    return {"request_key": str(uuid4()), "expected_revision": revision, **values}
