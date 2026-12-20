import pytest

from core_apps.admin_api.models import StaffProfile
from core_apps.admin_api.property_pricing import admin_list_price


@pytest.mark.django_db
def test_admin_property_list_includes_location(api_client, superuser, user, make_property):
    StaffProfile.objects.create(user=superuser, role_name="system_owner")
    prop = make_property(owner=user, district="حي الجامعة")
    api_client.force_authenticate(superuser)

    response = api_client.get("/api/v1/admin/properties/")

    assert response.status_code == 200
    item = next(item for item in response.data["results"] if item["id"] == str(prop.id))
    assert item["location"] == "حي الجامعة، Cairo"


@pytest.mark.django_db
def test_admin_property_review_shows_each_rental_offer(api_client, superuser, user, make_property):
    StaffProfile.objects.create(user=superuser, role_name="system_owner")
    prop = make_property(owner=user)
    prop.price = 0
    prop.rental_inventory = {"offers": [
        {"name": "الغرفة الأولى", "terms": {"price": "1500.50", "price_period": "monthly"}},
        {"name": "الغرفة الثانية", "terms": {"price": "200", "price_period": "weekly"}},
        {"name": "قديم", "archived": True, "terms": {"price": "100", "price_period": "monthly"}},
    ]}
    prop.save(update_fields=["price", "rental_inventory"])
    api_client.force_authenticate(superuser)

    response = api_client.get(f"/api/v1/admin/properties/{prop.id}/")

    assert response.status_code == 200
    data = response.json()["data"]
    assert data["has_rental_inventory"] is True
    assert data["rental_offer_prices"] == [
        {"name": "الغرفة الأولى", "price": "1,500.5 ج.م", "price_period": "monthly"},
        {"name": "الغرفة الثانية", "price": "200 ج.م", "price_period": "weekly"},
    ]
    assert admin_list_price(prop) == "الغرفة الأولى: 1,500.5 ج.م شهرياً، الغرفة الثانية: 200 ج.م أسبوعياً"


@pytest.mark.django_db
def test_admin_pricing_handles_legacy_and_empty_inventory(user, make_property):
    prop = make_property(owner=user)
    prop.price = 2500
    prop.rental_inventory = {}
    assert admin_list_price(prop) == "2,500 ج.م"
    prop.rental_inventory = {"offers": []}
    assert admin_list_price(prop) == "السعر غير متاح"
