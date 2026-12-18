"""Viewing dates gate publication and give every visit request a time window."""

from datetime import timedelta
from uuid import uuid4

import pytest
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from core_apps.features.planning_models import PlanningEvent
from core_apps.properties.models import OwnerAvailabilitySlot, Property, PropertyVisit
from core_apps.properties.services.moderation import decide, version
from core_apps.properties.services.public_access import public_properties
from core_apps.properties.services.viewing_dates import notify_passed_windows

from .test_mobile_api_updates import create_property
from .viewing_support import add_viewing_date, response_body

pytestmark = pytest.mark.django_db


def client_for(person):
    client = APIClient()
    client.force_authenticate(user=person)
    return client


def day(offset):
    return str(timezone.localdate() + timedelta(days=offset))


def put_dates(client, prop, dates, note=""):
    return client.put(
        reverse("owner-viewing-dates", kwargs={"property_id": prop.id}),
        {"dates": dates, "note": note},
        format="json",
    )


def request_visit(client, prop, **body):
    return client.post(
        reverse("property-visit-create", kwargs={"property_id": prop.id}),
        {"note": "", **body},
        format="json",
        HTTP_IDEMPOTENCY_KEY=str(uuid4()),
    )


def schedule(client, visit, **body):
    visit.refresh_from_db()
    return client.post(
        reverse("visit-schedule", kwargs={"id": visit.id}),
        {"expected_revision": visit.revision, **body},
        format="json",
    )


def owner_detail(client, visit):
    return client.get(
        reverse("owner-visit-request-detail", kwargs={"id": visit.id})
    ).json()["data"]


def tenant_detail(client, visit):
    return client.get(
        reverse("tenant-visit-request-detail", kwargs={"id": visit.id})
    ).json()["data"]


def test_approval_waits_for_viewing_dates_then_publishes(
    user, another_user, superuser, apartment_type
):
    prop = create_property(user, apartment_type, status=Property.Status.UNDER_REVIEW)
    prop.refresh_from_db()
    decide(
        prop.id,
        reviewer=superuser,
        action="approve",
        expected_version=version(prop),
        request_key=str(uuid4()),
    )
    prop.refresh_from_db()
    assert prop.status == Property.Status.AWAITING_AVAILABILITY and prop.is_verified
    assert not public_properties().filter(pk=prop.pk).exists()
    tenant = client_for(another_user)
    detail_url = reverse("property-detail", kwargs={"id": prop.id})
    assert tenant.get(detail_url).status_code == 404

    owner = client_for(user)
    accepted = owner.get(reverse("my-property-list"), {"status": "accepted"}).json()
    rows = accepted.get("data", accepted)
    rows = rows["results"] if isinstance(rows, dict) else rows
    assert [row["viewing_dates_state"] for row in rows] == ["missing"]
    event = PlanningEvent.objects.get(event_key__startswith="property.moderation:")
    from core_apps.features.services.planning_notifications_parts.event_copy import (
        event_copy,
    )

    assert "viewing dates" in event_copy(event)["body"]

    saved = put_dates(
        owner,
        prop,
        [
            {"date": day(2), "start": "17:00", "end": "19:00"},
            {"date": day(4), "start": "10:00", "end": "12:00"},
        ],
        note="Call when you arrive",
    )
    assert saved.status_code == 200, saved.data
    assert saved.data["state"] == "ready" and len(saved.data["dates"]) == 2
    prop.refresh_from_db()
    assert prop.status == Property.Status.VERIFIED
    public = tenant.get(detail_url).json()["data"]
    assert public["viewing_note"] == "Call when you arrive"
    assert [(d["date"], d["start"], d["end"]) for d in public["viewing_dates"]] == [
        (day(2), "17:00", "19:00"),
        (day(4), "10:00", "12:00"),
    ]


def test_hidden_approved_listing_without_dates_returns_awaiting(user, apartment_type):
    from core_apps.properties.services.property import PropertyService

    prop = create_property(user, apartment_type, is_verified=True)
    PropertyService.toggle_property_visibility(prop, True)
    PropertyService.toggle_property_visibility(prop, False)
    prop.refresh_from_db()
    assert prop.status == Property.Status.AWAITING_AVAILABILITY


@pytest.mark.parametrize(
    "dates, field",
    [
        ([], "dates"),
        ([{"date": day(i + 1), "start": "10:00", "end": "11:00"} for i in range(6)], "dates"),
        ([{"date": day(-1), "start": "10:00", "end": "11:00"}], "dates.date"),
        ([{"date": day(1), "start": "12:00", "end": "11:00"}], "dates.end"),
        ([{"date": day(1), "start": "1pm", "end": "14:00"}], "dates.start"),
        ([{"date": day(200), "start": "10:00", "end": "11:00"}], "dates.date"),
        (
            [
                {"date": day(1), "start": "10:00", "end": "12:00"},
                {"date": day(1), "start": "11:00", "end": "13:00"},
            ],
            "dates",
        ),
    ],
)
def test_viewing_dates_are_validated(user, apartment_type, dates, field):
    prop = create_property(user, apartment_type)
    response = put_dates(client_for(user), prop, dates)
    assert response.status_code == 400
    assert not OwnerAvailabilitySlot.objects.exists()


def test_only_the_owner_edits_and_save_replaces_upcoming_dates(
    user, another_user, apartment_type
):
    prop = create_property(user, apartment_type)
    assert put_dates(client_for(another_user), prop, [
        {"date": day(1), "start": "10:00", "end": "11:00"}
    ]).status_code == 403
    owner = client_for(user)
    assert put_dates(owner, prop, [{"date": day(1), "start": "10:00", "end": "11:00"}],
                     note="x" * 501).status_code == 400
    put_dates(owner, prop, [
        {"date": day(1), "start": "10:00", "end": "11:00"},
        {"date": day(2), "start": "10:00", "end": "11:00"},
    ])
    kept = OwnerAvailabilitySlot.objects.get(date=day(2))
    saved = put_dates(owner, prop, [
        {"date": day(2), "start": "10:00", "end": "12:00"},
        {"date": day(3), "start": "16:00", "end": "18:00"},
    ])
    assert saved.status_code == 200
    assert sorted(
        (str(s.date), s.time.strftime("%H:%M"), s.end_time.strftime("%H:%M"))
        for s in OwnerAvailabilitySlot.objects.all()
    ) == [(day(2), "10:00", "12:00"), (day(3), "16:00", "18:00")]
    assert OwnerAvailabilitySlot.objects.filter(pk=kept.pk).exists()


def test_tenant_picks_an_owner_date_and_owner_accepts_it(
    user, another_user, apartment_type
):
    prop = create_property(user, apartment_type)
    slot = add_viewing_date(prop, days=2, start="17:00", end="19:00")
    tenant, owner = client_for(another_user), client_for(user)
    created = request_visit(
        tenant, prop, availability_slot_id=str(slot.id), note="Coming with my brother"
    )
    assert created.status_code == 201, created.data
    visit = PropertyVisit.objects.get()
    assert (visit.visit_date, visit.visit_time.strftime("%H:%M")) == (slot.date, "17:00")
    assert visit.visit_end_time.strftime("%H:%M") == "19:00"

    card = owner.get(reverse("owner-visit-request-list")).json()["data"]
    card = card["results"][0] if isinstance(card, dict) else card[0]
    assert card["schedule"]["from_owner_dates"] and card["schedule"]["awaiting"] == "owner"
    detail = owner_detail(owner, visit)
    assert detail["note"] == "Coming with my brother"
    assert {
        key: detail["actions"][key]
        for key in ("can_accept", "can_reject", "can_counter", "waiting_for_tenant")
    } == {
        "can_accept": True,
        "can_reject": True,
        "can_counter": True,
        "waiting_for_tenant": False,
    }
    assert detail["schedule"]["history"][0]["by"] == "tenant"
    assert "17:00" not in detail["schedule"]["window_label"]  # human labels
    assert not tenant_detail(tenant, visit)["actions"]["can_counter"]

    accepted = owner.post(
        reverse("owner-visit-request-accept", kwargs={"id": visit.id}),
        response_body(visit.revision),
        format="json",
    )
    assert accepted.status_code == 200, accepted.data
    visit.refresh_from_db()
    assert visit.status == "confirmed" and visit.visit_end_time is not None
    assert tenant_detail(tenant, visit)["schedule"]["awaiting"] is None


def test_counter_negotiation_until_the_tenant_agrees(user, another_user, apartment_type):
    prop = create_property(user, apartment_type)
    add_viewing_date(prop, days=2)
    tenant, owner = client_for(another_user), client_for(user)
    created = request_visit(
        tenant,
        prop,
        proposed_time={"date": day(5), "start": "20:00", "end": "21:00"},
        note="Evenings only",
    )
    assert created.status_code == 201, created.data
    visit = PropertyVisit.objects.get()
    assert visit.schedule_source == "tenant_counter"
    # Out of turn: the tenant waits for the owner.
    assert schedule(tenant, visit, action="counter",
                    proposed_time={"date": day(6), "start": "10:00", "end": "11:00"}
                    ).status_code == 400
    stale = owner.post(
        reverse("visit-schedule", kwargs={"id": visit.id}),
        {"expected_revision": visit.revision + 5, "action": "counter",
         "proposed_time": {"date": day(6), "start": "18:00", "end": "19:00"}},
        format="json",
    )
    assert stale.status_code == 409

    countered = schedule(
        owner, visit, action="counter", note="I finish work at 6",
        proposed_time={"date": day(6), "start": "18:00", "end": "19:00"},
    )
    assert countered.status_code == 200, countered.data
    assert countered.data["schedule"]["awaiting"] == "tenant"
    assert countered.data["actions"]["waiting_for_tenant"]
    assert PlanningEvent.objects.filter(
        recipient=another_user, destination__change="time_countered"
    ).exists()
    visit.refresh_from_db()
    assert owner.post(
        reverse("owner-visit-request-accept", kwargs={"id": visit.id}),
        response_body(visit.revision), format="json",
    ).status_code == 400

    view = tenant_detail(tenant, visit)
    assert view["actions"]["can_accept_time"] and view["actions"]["can_counter"]
    assert [h["by"] for h in view["schedule"]["history"]] == ["tenant", "owner"]
    assert view["schedule"]["history"][1]["note"] == "I finish work at 6"
    assert len(view["schedule"]["owner_dates"]) == 1

    agreed = schedule(tenant, visit, action="accept")
    assert agreed.status_code == 200, agreed.data
    visit.refresh_from_db()
    assert visit.status == "confirmed"
    assert (str(visit.visit_date), visit.visit_time.strftime("%H:%M")) == (day(6), "18:00")
    from core_apps.notifications.models import Notification

    assert Notification.objects.filter(
        user=user, notification_type=Notification.NotificationType.VISIT_ACCEPTED
    ).exists()


def test_owner_declines_during_negotiation(user, another_user, apartment_type):
    prop = create_property(user, apartment_type)
    tenant, owner = client_for(another_user), client_for(user)
    request_visit(tenant, prop, proposed_time={"date": day(3), "start": "09:00", "end": "10:00"})
    visit = PropertyVisit.objects.get()
    rejected = owner.post(
        reverse("owner-visit-request-reject", kwargs={"id": visit.id}),
        response_body(visit.revision, reason="visit_unavailable"),
        format="json",
    )
    assert rejected.status_code == 200, rejected.data
    visit.refresh_from_db()
    assert visit.status == "rejected"
    assert schedule(owner, visit, action="counter",
                    proposed_time={"date": day(4), "start": "09:00", "end": "10:00"}
                    ).status_code == 400


def test_request_without_a_time_lets_the_owner_suggest_one(
    user, another_user, apartment_type
):
    prop = create_property(user, apartment_type)
    add_viewing_date(prop)
    tenant, owner = client_for(another_user), client_for(user)
    assert request_visit(tenant, prop, note="older app").status_code == 201
    visit = PropertyVisit.objects.get()
    detail = owner_detail(owner, visit)
    assert detail["schedule"] is None and detail["actions"]["can_counter"]
    assert schedule(owner, visit, action="counter",
                    proposed_time={"date": day(3), "start": "12:00", "end": "13:00"}
                    ).status_code == 200
    assert tenant_detail(tenant, visit)["actions"]["can_accept_time"]


def test_request_rejects_unknown_or_passed_choices(user, another_user, apartment_type):
    prop = create_property(user, apartment_type)
    other = create_property(user, apartment_type, title="Other")
    foreign = add_viewing_date(other)
    tenant = client_for(another_user)
    assert request_visit(tenant, prop, availability_slot_id=str(foreign.id)).status_code == 400
    assert request_visit(
        tenant, prop, proposed_time={"date": day(-1), "start": "10:00", "end": "11:00"}
    ).status_code == 400
    assert not PropertyVisit.objects.exists()


def test_owner_is_told_once_when_each_window_passes(user, apartment_type):
    prop = create_property(user, apartment_type)
    slot = add_viewing_date(prop, days=0, start="00:00", end="00:30")
    from datetime import time
    from core_apps.properties.services.viewing_dates import instant

    later = instant(timezone.localdate(), time(23, 0))
    assert notify_passed_windows(now=later) == 1
    assert notify_passed_windows(now=later) == 0
    event = PlanningEvent.objects.get(event_key=f"viewing-dates:{slot.id}:passed")
    assert event.recipient == user
    assert event.destination["event_kind"] == "viewing_dates_passed"
    prop.refresh_from_db()
    assert prop.status == Property.Status.VERIFIED  # stays published
