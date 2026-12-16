"""The Django admin carries Sukoon's mark, favicon and slogan."""

import pytest
from django.contrib.staticfiles import finders
from django.urls import reverse

from core_apps.admin_api.models import StaffProfile
from core_apps.users.models import User

SLOGAN = "Your next home, straight from the owner"


@pytest.fixture
def plain_static(settings):
    settings.STORAGES = {
        **settings.STORAGES,
        "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
    }


@pytest.mark.django_db
def test_login_page_shows_the_sukoon_lockup(client, plain_static):
    response = client.get(reverse("admin:login"))
    page = response.content.decode()
    assert response.status_code == 200
    assert "<title>Log in | Sukoon Admin</title>" in page
    assert 'href="/static/sukoon/admin/brand.css"' in page
    assert 'href="/static/sukoon/admin/favicon.ico"' in page
    assert 'src="/static/sukoon/admin/logo.png"' in page
    assert SLOGAN in page


@pytest.mark.django_db
def test_dashboard_tab_carries_the_slogan(client, plain_static):
    staff = User.objects.create_superuser(
        email="branding-staff@example.com",
        first_name="Branding",
        last_name="Staff",
        password="Branding-pass-1",
    )
    StaffProfile.objects.create(user=staff, role_name="system_owner")
    client.force_login(staff)
    response = client.get(reverse("admin:index"))
    page = response.content.decode()
    assert response.status_code == 200
    assert f"<title>Sukoon – {SLOGAN}</title>" in page
    assert "Site administration</h1>" in page


@pytest.mark.parametrize("name", ["brand.css", "logo.png", "favicon.ico", "apple-touch-icon.png"])
def test_brand_assets_are_collected(name):
    assert finders.find(f"sukoon/admin/{name}")
