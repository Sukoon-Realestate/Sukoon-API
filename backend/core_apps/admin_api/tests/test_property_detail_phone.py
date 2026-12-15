import pytest

from core_apps.admin_api.models import StaffProfile


@pytest.mark.django_db
@pytest.mark.parametrize("phone", ["+201012345678", "", None])
def test_property_detail_renders_owner_phone_as_text(
    api_client, superuser, user, make_property, phone
):
    StaffProfile.objects.create(user=superuser, role_name="system_owner")
    profile = user.profile
    if phone is None:
        profile.delete()
    else:
        profile.phone_number = phone
        profile.save(update_fields=["phone_number"])
    prop = make_property(owner=user)
    api_client.force_authenticate(superuser)

    response = api_client.get(f"/api/v1/admin/properties/{prop.id}/")

    assert response.status_code == 200
    assert response.json()["data"]["owner_phone"] == (phone or "")
    assert response["Cache-Control"] == "private, no-store"
