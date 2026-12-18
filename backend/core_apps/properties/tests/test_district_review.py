"""Owner-typed districts wait for the reviewer, who adds or links them."""

from uuid import uuid4

import pytest
from django.urls import reverse
from rest_framework.test import APIClient

from core_apps.common.content_models import ContentEditAudit
from core_apps.features.models import RentalAuditEvent
from core_apps.features.services.rental_phase2 import RentalConflict
from core_apps.properties.models import District, Property
from core_apps.properties.services import PropertyService
from core_apps.properties.services.district_review import resolve
from core_apps.properties.services.moderation import capabilities, decide, version

from .test_listing_input_matrix import _create_body, _verified_client

pytestmark = pytest.mark.django_db


def _create(user, apartment_type, cairo_governorate, cairo_city, **extra):
    response = _verified_client(user).post(
        reverse("property-create"),
        _create_body(apartment_type, cairo_governorate, cairo_city, **extra),
        format="json",
    )
    assert response.status_code == 201, response.content
    return Property.objects.get(id=response.data["id"])


def _resolve(prop, reviewer, **kw):
    prop.refresh_from_db()
    return resolve(
        prop.id,
        reviewer=reviewer,
        expected_version=kw.pop("expected_version", version(prop)),
        request_key=kw.pop("request_key", str(uuid4())),
        **kw,
    )


def _approve(prop, reviewer):
    prop.refresh_from_db()
    return decide(
        prop.id,
        reviewer=reviewer,
        action="approve",
        expected_version=version(prop),
        request_key=str(uuid4()),
    )


@pytest.fixture
def listing(user, apartment_type, cairo_governorate, cairo_city):
    return _create(
        user, apartment_type, cairo_governorate, cairo_city, district="  New  Maadi "
    )


def test_typed_district_waits_for_review_and_blocks_approval(listing, superuser):
    assert listing.district_pending_review
    assert listing.district_catalog_id is None
    assert listing.district == "  New  Maadi ".strip()
    assert not capabilities(listing, superuser)["approve"]["enabled"]
    with pytest.raises(RentalConflict):
        _approve(listing, superuser)
    listing.refresh_from_db()
    assert listing.status == Property.Status.UNDER_REVIEW


def test_catalog_name_typed_by_owner_links_without_review(
    user, apartment_type, cairo_governorate, cairo_city
):
    maadi = District.objects.create(city=cairo_city, name="Maadi", name_ar="المعادي")
    prop = _create(
        user, apartment_type, cairo_governorate, cairo_city, district="المعادى"
    )
    assert prop.district_catalog_id == maadi.pk
    assert prop.district == "Maadi"
    assert not prop.district_pending_review


def test_reviewer_adds_typed_district_to_catalog_then_approves(listing, superuser):
    data, code, replayed = _resolve(listing, superuser, mode="create", name="New Maadi")
    assert code == 201 and not replayed and data["created"]
    district = District.objects.get(id=data["district_id"])
    assert district.city_id == listing.city_id and district.is_active
    listing.refresh_from_db()
    assert listing.district_catalog_id == district.pk
    assert listing.district == "New Maadi"
    assert not listing.district_pending_review
    assert data["version"] == version(listing)
    assert ContentEditAudit.objects.filter(
        kind="districts", object_id=str(district.id)
    ).exists()
    assert RentalAuditEvent.objects.filter(
        subject_id=listing.id, action="property.district.created"
    ).exists()
    assert capabilities(listing, superuser)["approve"]["enabled"]
    _approve(listing, superuser)
    listing.refresh_from_db()
    assert listing.status == Property.Status.AWAITING_AVAILABILITY


def test_reviewer_links_existing_district(listing, superuser):
    existing = District.objects.create(city=listing.city, name="Maadi")
    data, code, _ = _resolve(
        listing, superuser, mode="link", district_id=str(existing.id)
    )
    assert code == 200 and not data["created"]
    listing.refresh_from_db()
    assert listing.district_catalog_id == existing.pk
    assert listing.district == "Maadi"
    assert District.objects.filter(city=listing.city).count() == 1


def test_creating_a_name_the_catalog_has_links_it(listing, superuser):
    existing = District.objects.create(city=listing.city, name="New Maadi")
    data, _, _ = _resolve(listing, superuser, mode="create", name="new maadi")
    assert data["district_id"] == str(existing.id) and not data["created"]
    assert District.objects.filter(city=listing.city).count() == 1


def test_disabled_catalog_name_is_refused(listing, superuser):
    from rest_framework.exceptions import ValidationError

    District.objects.create(city=listing.city, name="New Maadi", is_active=False)
    with pytest.raises(ValidationError):
        _resolve(listing, superuser, mode="create")
    listing.refresh_from_db()
    assert listing.district_pending_review


def test_link_refuses_another_city(listing, superuser, cairo_governorate):
    from rest_framework.exceptions import ValidationError
    from core_apps.properties.models import City

    other = City.objects.create(governorate=cairo_governorate, name="Giza")
    foreign = District.objects.create(city=other, name="Dokki")
    with pytest.raises(ValidationError):
        _resolve(listing, superuser, mode="link", district_id=str(foreign.id))


def test_stale_version_and_owner_reviewer_are_refused(listing, superuser):
    from rest_framework.exceptions import PermissionDenied

    stale = version(listing)
    PropertyService.update_property(listing, {"price": 4000})
    with pytest.raises(RentalConflict):
        _resolve(listing, superuser, mode="create", expected_version=stale)
    listing.owner.is_staff = listing.owner.is_superuser = True
    listing.owner.save(update_fields=["is_staff", "is_superuser"])
    with pytest.raises(PermissionDenied):
        _resolve(listing, listing.owner, mode="create")
    assert not District.objects.exists()


def test_replay_returns_the_original_receipt(listing, superuser):
    listing.refresh_from_db()
    args = {"expected_version": version(listing), "request_key": str(uuid4())}
    first = _resolve(listing, superuser, mode="create", **args)
    second = _resolve(listing, superuser, mode="create", **args)
    assert second[:2] == first[:2] and second[2]
    assert District.objects.count() == 1


def test_resolved_listing_has_nothing_pending(listing, superuser):
    _resolve(listing, superuser, mode="create")
    with pytest.raises(RentalConflict):
        _resolve(listing, superuser, mode="create")


def _edited(prop, data):
    from core_apps.properties.serializers import PropertySerializer

    serializer = PropertySerializer(prop, data=data, partial=True)
    assert serializer.is_valid(), serializer.errors
    return serializer.validated_data


def test_owner_edit_keeps_or_raises_review_state(listing, user):
    response = _verified_client(user).patch(
        reverse("property-update", kwargs={"id": listing.id}),
        {"title": "Renamed"},
        format="json",
    )
    assert response.status_code == 200, response.content
    listing.refresh_from_db()
    assert listing.district_pending_review
    # Saving a district change reaches company listing propagation, whose JSON
    # lookup SQLite lacks; the validated write carries the review state.
    assert _edited(listing, {"district": listing.district})["district_pending_review"]
    assert not _edited(listing, {"district": ""})["district_pending_review"]
    assert _edited(listing, {"district": "Another place"})["district_pending_review"]
    legacy = Property.objects.get(pk=listing.pk)
    legacy.district_pending_review = False
    assert not _edited(legacy, {"district": legacy.district})["district_pending_review"]


def test_legacy_free_text_stays_approvable(
    user, superuser, apartment_type, cairo_governorate, cairo_city
):
    prop = Property.objects.create(
        owner=user,
        title="Legacy",
        property_type=apartment_type,
        governorate=cairo_governorate,
        city=cairo_city,
        district="Nasr City",
    )
    assert not prop.district_pending_review
    _approve(prop, superuser)


def test_admin_api_detail_and_district_command(listing, superuser):
    client = APIClient()
    client.force_authenticate(superuser)
    detail = client.get(f"/api/v1/admin/properties/{listing.id}/").json()["data"]
    assert detail["district_review"]["status"] == "pending"
    assert detail["district_review"]["name"] == "New  Maadi"
    assert detail["district_review"]["city_id"] == str(listing.city.id)
    assert not detail["actions"]["approve"]["enabled"]
    rows = client.get("/api/v1/admin/properties/", {"status": "under_review"}).data
    assert rows["results"][0]["district_pending_review"] is True
    response = client.post(
        f"/api/v1/admin/properties/{listing.id}/district/",
        {"mode": "create", "name": "New Maadi", "expected_version": detail["review_version"]},
        format="json",
        HTTP_IDEMPOTENCY_KEY=str(uuid4()),
    )
    assert response.status_code == 201, response.content
    detail = client.get(f"/api/v1/admin/properties/{listing.id}/").json()["data"]
    assert detail["district_review"]["status"] == "catalog"
    assert detail["actions"]["approve"]["enabled"]


def test_admin_api_link_requires_a_district(listing, superuser):
    client = APIClient()
    client.force_authenticate(superuser)
    listing.refresh_from_db()
    response = client.post(
        f"/api/v1/admin/properties/{listing.id}/district/",
        {"mode": "link", "expected_version": version(listing)},
        format="json",
        HTTP_IDEMPOTENCY_KEY=str(uuid4()),
    )
    assert response.status_code == 400


def test_public_district_search(api_client, cairo_city):
    District.objects.create(city=cairo_city, name="Maadi", name_ar="المعادي")
    District.objects.create(city=cairo_city, name="Zamalek")
    url = f"/api/v1/properties/cities/{cairo_city.id}/districts/"
    names = [row["name"] for row in api_client.get(url, {"search": "maa"}).data["results"]]
    assert names == ["Maadi"]
    assert len(api_client.get(url, {"search": "المعا"}).data["results"]) == 1
    assert api_client.get(url).data["count"] == 2
