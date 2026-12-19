"""The search assistant turns a tenant's own words into real search filters."""

import pytest

from core_apps.features.planning_discovery_views_parts.assistant_understanding import (
    understand,
)
from core_apps.properties.models import City, District, Governorate, PropertyType
from .test_funded_settlement import command
from .test_planning_cycles import post
from .test_rental_phase2 import rental_participants  # noqa: F401


@pytest.fixture
def places(db):
    alexandria = City.objects.create(
        name="Alexandria", governorate=Governorate.objects.create(name="Alexandria")
    )
    cairo_governorate = Governorate.objects.create(name="Cairo")
    City.objects.create(name="Cairo", governorate=cairo_governorate)
    new_cairo = City.objects.create(name="New Cairo", governorate=cairo_governorate)
    City.objects.create(
        name="Tanta", governorate=Governorate.objects.create(name="Gharbia")
    )
    stanley = District.objects.create(name="ستانلي", city=alexandria)
    smouha = District.objects.create(name="Smouha", city=alexandria)
    settlement = District.objects.create(name="التجمع الخامس", city=new_cairo)
    for slug in ("apartment", "studio"):
        PropertyType.objects.get_or_create(slug=slug, defaults={"name": slug.title()})
    return {
        "alexandria": alexandria,
        "stanley": stanley,
        "smouha": smouha,
        "new_cairo": new_cairo,
        "settlement": settlement,
    }


def labels(chips):
    return [c["label"] for c in chips]


@pytest.mark.django_db
def test_district_and_type_from_a_short_arabic_request(places):
    filters, chips, leftover, notes = understand("انا عايز شقة في ستانلي", "ar")
    assert filters["city"] == str(places["alexandria"].id)
    assert filters["district_ids"] == [str(places["stanley"].id)]
    assert filters["property_type"] == "apartment"
    assert labels(chips) == ["الإسكندرية", "ستانلي", "شقة"]
    assert leftover == [] and notes == []


@pytest.mark.django_db
def test_the_last_named_place_corrects_an_earlier_one(places):
    # The dictated request that produced unrelated listings in production.
    filters, chips, leftover, _ = understand(
        "‏بدور على شقة في القاهرة استنى اسكندرية", "ar"
    )
    assert filters["city"] == str(places["alexandria"].id)
    assert "district_ids" not in filters
    assert filters["property_type"] == "apartment"
    assert leftover == []


@pytest.mark.django_db
def test_a_district_and_its_city_together_keep_the_district(places):
    filters, _, _, _ = understand("شقه بستانلي اسكندريه", "ar")
    assert filters["district_ids"] == [str(places["stanley"].id)]


@pytest.mark.django_db
def test_budget_rooms_furnishing_and_period_in_dialect(places):
    filters, chips, _, _ = understand(
        "شقة في سموحة 3 غرف مفروشة تحت ١٠ الاف في الشهر", "ar"
    )
    assert filters["district_ids"] == [str(places["smouha"].id)]
    assert filters["bedrooms"] == "3"
    assert filters["is_furnished"] == "true"
    assert (filters["price_max"], filters["price_period"]) == ("10000", "monthly")
    assert "حتى 10,000 ج.م" in labels(chips)


@pytest.mark.django_db
def test_range_scope_audience_and_unmatched_words(places):
    filters, _, leftover, _ = understand(
        "غرفة لطالبة في سموحة قريبة من الكلية من 3000 ل 5000", "ar"
    )
    assert filters["rental_scope"] == "room"
    assert filters["suitable_for"] == "female_students"
    assert (filters["price_min"], filters["price_max"]) == ("3000", "5000")
    assert leftover == ["قريبة من الكلية"]


@pytest.mark.django_db
def test_alias_amenities_and_english(places):
    filters, _, _, _ = understand("استوديو في التجمع فيه تكييف واسانسير", "ar")
    assert filters["district_ids"] == [str(places["settlement"].id)]
    assert filters["property_type"] == "studio"
    assert filters["amenities"] == ["has_elevator", "has_air_conditioning"]
    filters, chips, _, _ = understand(
        "2 bedroom furnished apartment in Smouha, Alexandria under 12k per month",
        "en",
    )
    assert filters["bedrooms"] == "2" and filters["price_max"] == "12000"
    assert labels(chips)[:2] == ["Alexandria", "Smouha"]


@pytest.mark.django_db
def test_a_governorate_with_one_city_uses_that_city(places):
    filters, chips, _, _ = understand("شقة في الغربية", "ar")
    assert labels(chips)[0] == "طنطا" and filters["city"]


@pytest.mark.django_db
def test_unknown_places_are_reported_not_guessed(places):
    filters, chips, leftover, _ = understand("بنتهاوس في بلد مش موجودة", "ar")
    assert "city" not in filters
    assert leftover == ["بلد مش موجودة"]


@pytest.mark.django_db
def test_the_endpoint_searches_what_was_asked_not_the_open_listing(
    rental_participants, places  # noqa: F811
):
    _, tenant, _, prop, offer_id = rental_participants
    prop.city = places["alexandria"]
    prop.governorate = places["alexandria"].governorate
    prop.district_catalog = places["stanley"]
    prop.property_type = PropertyType.objects.get(slug="apartment")
    prop.save()
    body = command(
        text="انا عايز شقة في ستانلي",
        session_id="stanley",
        language="ar",
        retain_history=False,
        context={
            "property_id": str(prop.id),
            "offer_id": offer_id,
            "filters": {"search": "", "city": "", "district": "", "amenities": []},
        },
    )
    reply = post(tenant, "tenant-assistant/turns/", body, 201).data["resource"]
    assert reply["filters"]["district_ids"] == [str(places["stanley"].id)]
    assert reply["filters"]["property_type"] == "apartment"
    assert [c["id"] for c in reply["understood"]] == [
        "city",
        "district_ids",
        "property_type",
    ]
    assert reply["not_understood"] == []
    follow_up = command(
        text="مفروشة",
        session_id="stanley",
        language="ar",
        retain_history=False,
        previous_turn_id=reply["id"],
        context={"filters": reply["filters"]},
    )
    refined = post(tenant, "tenant-assistant/turns/", follow_up, 201).data["resource"]
    assert refined["filters"]["district_ids"] == [str(places["stanley"].id)]
    assert refined["filters"]["is_furnished"] == "true"
    assert [c["id"] for c in refined["understood"]] == ["is_furnished"]


@pytest.mark.django_db
def test_nothing_understood_returns_no_unrelated_listings(
    rental_participants, places  # noqa: F811
):
    _, tenant, _, _, _ = rental_participants
    body = command(
        text="حاجة كويسة",
        session_id="vague",
        language="ar",
        retain_history=False,
        context={"filters": {}},
    )
    reply = post(tenant, "tenant-assistant/turns/", body, 201).data["resource"]
    assert reply["grounded_property_ids"] == [] and reply["understood"] == []
    assert "شقة في ستانلي" in reply["text"]
