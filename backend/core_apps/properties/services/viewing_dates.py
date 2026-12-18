"""Owner viewing dates: the publication gate and the visit-request schedule.

An approved listing is published only once its owner has saved at least one
viewing window (up to five upcoming). Tenants request one of those windows or
suggest their own; the other party then accepts, counters or declines.
"""

from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError

from ..models import OwnerAvailabilitySlot, Property, PropertyVisit

MAX_DATES = 5
HORIZON_DAYS = 180
NOTE_LIMIT = 500
HISTORY_LIMIT = 20
CAIRO = ZoneInfo("Africa/Cairo")


def instant(day, at):
    return datetime.combine(day, at).replace(tzinfo=CAIRO)


def window_end(slot):
    return slot.end_time or slot.time


def upcoming_slots(prop):
    """Enabled windows that have not finished yet, soonest first."""
    now = timezone.now()
    rows = OwnerAvailabilitySlot.objects.filter(
        property=prop, is_enabled=True, date__gte=timezone.localdate()
    ).order_by("date", "time")
    return [slot for slot in rows if instant(slot.date, window_end(slot)) > now]


def published_status(prop):
    """The status an approved listing takes: live only with viewing dates."""
    if OwnerAvailabilitySlot.objects.filter(property=prop, is_enabled=True).exists():
        return Property.Status.VERIFIED
    return Property.Status.AWAITING_AVAILABILITY


def dates_state(prop):
    """Owner prompt: missing (never set), passed (none upcoming) or ready."""
    if not OwnerAvailabilitySlot.objects.filter(property=prop, is_enabled=True).exists():
        return "missing"
    return "ready" if upcoming_slots(prop) else "passed"


def with_dates_state(queryset):
    """Annotate has_viewing_dates/has_upcoming_dates for owner lists."""
    from django.db.models import Exists, OuterRef, Q

    now = timezone.localtime()
    enabled = OwnerAvailabilitySlot.objects.filter(
        property=OuterRef("pk"), is_enabled=True
    )
    upcoming = enabled.filter(
        Q(date__gt=now.date())
        | Q(date=now.date(), end_time__gt=now.time())
        | Q(date=now.date(), end_time__isnull=True, time__gt=now.time())
    )
    return queryset.annotate(
        has_viewing_dates=Exists(enabled), has_upcoming_dates=Exists(upcoming)
    )


def annotated_state(prop):
    if not hasattr(prop, "has_viewing_dates"):
        return dates_state(prop)
    if not prop.has_viewing_dates:
        return "missing"
    return "ready" if prop.has_upcoming_dates else "passed"


def slot_projection(slot):
    return {
        "id": str(slot.id),
        "date": slot.date.isoformat(),
        "start": slot.time.strftime("%H:%M"),
        "end": window_end(slot).strftime("%H:%M"),
    }


def public_projection(prop):
    return {
        "dates": [slot_projection(slot) for slot in upcoming_slots(prop)],
        "note": prop.viewing_note,
    }


def owner_projection(prop):
    return {
        "property_id": str(prop.id),
        "status": prop.status,
        "state": dates_state(prop),
        "max_dates": MAX_DATES,
        **public_projection(prop),
    }


def _time(value, field):
    try:
        return datetime.strptime(str(value), "%H:%M").time()
    except (TypeError, ValueError):
        raise ValidationError({field: "Use a 24-hour HH:MM time."})


def parse_window(data, *, prefix=""):
    """Validate one future viewing window {date, start, end}."""
    if not isinstance(data, dict):
        raise ValidationError({prefix or "window": "Choose a day and a time window."})
    try:
        day = datetime.strptime(str(data.get("date")), "%Y-%m-%d").date()
    except (TypeError, ValueError):
        raise ValidationError({f"{prefix}date": "Choose a valid day."})
    start = _time(data.get("start"), f"{prefix}start")
    end = _time(data.get("end"), f"{prefix}end")
    if end <= start:
        raise ValidationError({f"{prefix}end": "The window must end after it starts."})
    today = timezone.localdate()
    if day > today + timedelta(days=HORIZON_DAYS):
        raise ValidationError({f"{prefix}date": "Choose a day within the next 180 days."})
    if instant(day, end) <= timezone.now():
        raise ValidationError({f"{prefix}date": "This time has already passed."})
    return day, start, end


def _note(value, limit=NOTE_LIMIT):
    note = str(value or "").strip()
    if len(note) > limit:
        raise ValidationError({"note": f"Keep the note within {limit} characters."})
    return note


def owner_property(actor, property_id, *, lock=False):
    rows = Property.objects.select_for_update() if lock else Property.objects
    prop = rows.filter(id=property_id).first()
    if prop is None:
        raise NotFound()
    if not actor.is_active or prop.owner_id != actor.pk or prop.retired_at:
        raise PermissionDenied()
    return prop


def read_viewing_dates(actor, property_id):
    return owner_projection(owner_property(actor, property_id))


@transaction.atomic
def set_viewing_dates(actor, property_id, data, *, auth=None):
    """Replace the upcoming windows (1-5) and note; publish an approved listing."""
    from core_apps.users.models import User
    from core_apps.users.services.sessions import validate_session

    current = User.objects.select_for_update().get(pk=actor.pk)
    if auth:
        validate_session(current, auth)
    prop = owner_property(current, property_id, lock=True)
    items = data.get("dates")
    if not isinstance(items, list) or not 1 <= len(items) <= MAX_DATES:
        raise ValidationError({"dates": f"Add between 1 and {MAX_DATES} viewing dates."})
    windows = sorted({parse_window(item, prefix="dates.") for item in items})
    for (day, start, end), (next_day, next_start, _) in zip(windows, windows[1:]):
        if day == next_day and next_start < end:
            raise ValidationError({"dates": "Viewing windows on the same day cannot overlap."})
    note = _note(data.get("note"))

    keep = set()
    for day, start, end in windows:
        slot, created = OwnerAvailabilitySlot.objects.get_or_create(
            property=prop,
            date=day,
            time=start,
            defaults={"owner": current, "end_time": end, "is_enabled": True},
        )
        if not created and (slot.end_time != end or not slot.is_enabled):
            slot.end_time, slot.is_enabled, slot.passed_notified_at = end, True, None
            slot.save(update_fields=["end_time", "is_enabled", "passed_notified_at", "updated_at"])
        keep.add(slot.pk)
    # Upcoming windows the owner removed. Past ones stay as request history.
    for slot in upcoming_slots(prop):
        if slot.pk not in keep:
            slot.delete()

    fields = ["viewing_note", "updated_at"]
    prop.viewing_note = note
    if prop.status == Property.Status.AWAITING_AVAILABILITY:
        prop.status = Property.Status.VERIFIED
        prop.review_revision += 1
        fields += ["status", "review_revision"]
    prop.save(update_fields=fields)
    return owner_projection(prop)


# ---------------------------------------------------------------- requests


def awaiting(visit):
    """Who must answer the current proposed time on a pending request."""
    if visit.status != PropertyVisit.Status.PENDING:
        return None
    # A request without a time (older app builds) waits for the owner's time.
    return "tenant" if visit.schedule_source == "owner_counter" else "owner"


def _history_entry(by, kind, day, start, end, note, slot=None):
    return {
        "by": by,
        "kind": kind,
        "date": day.isoformat(),
        "start": start.strftime("%H:%M"),
        "end": end.strftime("%H:%M"),
        "note": note,
        "availability_slot_id": str(slot.id) if slot else None,
        "at": timezone.now().isoformat(),
    }


def resolve_choice(prop, data):
    """A request/counter time: one of the owner's windows, or a suggested one."""
    slot_id = data.get("availability_slot_id")
    if slot_id:
        slot = next(
            (slot for slot in upcoming_slots(prop) if str(slot.id) == str(slot_id)),
            None,
        )
        if slot is None:
            raise ValidationError(
                {"availability_slot_id": "This viewing date is no longer available."}
            )
        return slot, slot.date, slot.time, window_end(slot)
    proposed = data.get("proposed_time")
    if proposed is None:
        return None
    day, start, end = parse_window(proposed, prefix="proposed_time.")
    return None, day, start, end


def apply_request_schedule(prop, data, validated):
    """Fill a new request's schedule fields from the tenant's choice."""
    choice = resolve_choice(prop, data)
    if choice is None:
        # Older app builds send a note only; the owner then suggests a time.
        return
    slot, day, start, end = choice
    kind = "availability" if slot else "tenant_counter"
    validated.update(
        visit_date=day,
        visit_time=start,
        visit_end_time=end,
        availability_slot=slot,
        schedule_source=kind,
        schedule_history=[
            _history_entry("tenant", kind, day, start, end, validated.get("note", ""), slot)
        ],
    )


def _notify_counter(visit, recipient_id):
    from core_apps.features.planning_models import PlanningEvent
    from .viewing_notifications import recipient_scope

    PlanningEvent.objects.get_or_create(
        event_key=f"viewing:{visit.id}:{visit.revision}:time_countered:{recipient_id}",
        defaults={
            "recipient_id": recipient_id,
            "destination": {
                "action_type": "view_visit",
                "event_kind": "viewing_changed",
                "target_id": str(visit.id),
                "visit_id": str(visit.id),
                "workspace": recipient_scope(visit, recipient_id),
                "schema_version": "1",
                "revision": visit.revision,
                "change": "time_countered",
            },
        },
    )


@transaction.atomic
def schedule_command(actor, visit_id, data):
    """counter: propose another time; accept: tenant agrees to the owner's time."""
    found = PropertyVisit.objects.filter(id=visit_id).select_related("property").first()
    if found is None:
        raise NotFound()
    prop = Property.objects.select_for_update().get(pk=found.property_id)
    visit = (
        PropertyVisit.objects.select_for_update(of=("self",))
        .select_related("property", "property__owner", "tenant")
        .get(pk=found.pk)
    )
    role = (
        "owner"
        if prop.owner_id == actor.pk
        else "tenant" if visit.tenant_id == actor.pk else None
    )
    if role is None:
        raise NotFound()
    if data.get("expected_revision") != visit.revision:
        from core_apps.common.idempotency import IdempotencyConflict

        raise IdempotencyConflict("This request changed. Refresh and review it again.")
    if awaiting(visit) != role:
        raise ValidationError({"action": "It is not your turn to answer this time."})
    action = data.get("action")
    if action == "accept":
        if role != "tenant":
            raise ValidationError({"action": "Accept the request instead."})
        from .visit import PropertyVisitService

        return PropertyVisitService.accept_visit(
            prop.owner, visit, agreed_by_tenant=True
        )
    if action != "counter":
        raise ValidationError({"action": "Choose accept or counter."})
    if len(visit.schedule_history) >= HISTORY_LIMIT:
        raise ValidationError({"action": "Agree on the time in chat or decline the request."})
    choice = resolve_choice(prop, data)
    if choice is None:
        raise ValidationError({"proposed_time": "Choose a day and a time window."})
    slot, day, start, end = choice
    note = _note(data.get("note"), 1000)
    kind = f"{role}_counter"
    visit.visit_date, visit.visit_time, visit.visit_end_time = day, start, end
    visit.availability_slot = slot
    visit.schedule_source = kind
    visit.schedule_history = [
        *visit.schedule_history,
        _history_entry(role, kind, day, start, end, note, slot),
    ]
    visit.save(
        update_fields=[
            "visit_date",
            "visit_time",
            "visit_end_time",
            "availability_slot",
            "schedule_source",
            "schedule_history",
            "updated_at",
        ]
    )
    _notify_counter(visit, visit.tenant_id if role == "owner" else prop.owner_id)
    return visit


# ---------------------------------------------------------------- reminders


def notify_passed_windows(now=None):
    """Tell owners once per finished window to add new viewing dates."""
    from core_apps.features.planning_models import PlanningEvent

    now = now or timezone.now()
    recent = (now - timedelta(days=1)).astimezone(CAIRO).date()
    rows = (
        OwnerAvailabilitySlot.objects.filter(
            passed_notified_at__isnull=True,
            is_enabled=True,
            end_time__isnull=False,
            date__gte=recent,
            date__lte=now.astimezone(CAIRO).date(),
            property__status=Property.Status.VERIFIED,
            property__retired_at__isnull=True,
        )
        .select_related("property")
        .order_by("date", "time")
    )
    sent = 0
    for slot in rows:
        if instant(slot.date, slot.end_time) > now:
            continue
        slot.passed_notified_at = now
        slot.save(update_fields=["passed_notified_at", "updated_at"])
        PlanningEvent.objects.get_or_create(
            event_key=f"viewing-dates:{slot.id}:passed",
            defaults={
                "recipient_id": slot.property.owner_id,
                "destination": {
                    "action_type": "view_property",
                    "event_kind": "viewing_dates_passed",
                    "property_id": str(slot.property_id),
                    "target_id": str(slot.property_id),
                    "workspace": "owner",
                    "schema_version": "1",
                    "revision": slot.property.review_revision,
                },
            },
        )
        sent += 1
    return sent

