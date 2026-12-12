import pytest
from django.urls import reverse

from core_apps.properties.models import Property
from core_apps.properties.tests.test_views import _create_property


@pytest.mark.django_db
@pytest.mark.parametrize("route", ["property-list", "property-homepage-list"])
def test_listing_returns_only_available_amenities(api_client, user, route):
    prop = _create_property(
        owner=user,
        status=Property.Status.VERIFIED,
        area=180,
        bedrooms=3,
        floor=0,
        has_elevator=True,
        has_wifi=True,
        has_air_conditioning=True,
        has_garage=False,
    )
    response = api_client.get(reverse(route))
    assert response.status_code == 200
    data = response.json()["data"]
    rows = data["results"] if isinstance(data, dict) else data
    row = next(item for item in rows if item["id"] == str(prop.id))
    assert row["area"] == 180
    assert row["bedrooms"] == 3
    assert row["floor"] == 0
    assert row["has_elevator"] is True
    assert "wifi" in row["amenities"]
    assert "air_conditioning" in row["amenities"]
    assert "garage" not in row["amenities"]


@pytest.mark.django_db
@pytest.mark.parametrize("kind", ["saved", "owner"])
def test_saved_and_owner_cards_include_property_facts(user, kind):
    from core_apps.properties.serializers.engagement import SavedPropertyCardSerializer
    from core_apps.properties.serializers.property_parts.property_new_list_serializer import MyPropertyListSerializer

    prop = _create_property(owner=user, area=180, bedrooms=3, floor=-1, has_elevator=False)
    serializer = SavedPropertyCardSerializer if kind == "saved" else MyPropertyListSerializer
    row = serializer(prop).data
    assert row["area"] == 180
    assert row["bedrooms"] == 3
    assert row["floor"] == -1
    assert row["has_elevator"] is False
