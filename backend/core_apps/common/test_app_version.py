"""Force update: the public config and the 426 gate."""

import pytest
from django.core.cache import cache
from rest_framework.test import APIClient

from core_apps.common.app_version import is_older, parse_version
from core_apps.common.models import AppVersionPolicy

pytestmark = pytest.mark.django_db


@pytest.fixture(autouse=True)
def fresh_cache():
    cache.clear()


def policy(platform="android", minimum="2.0.0"):
    return AppVersionPolicy.objects.create(
        platform=platform,
        min_version=minimum,
        latest_version="2.1.0",
        store_url="https://store.example/app",
    )


def test_versions_compare_numerically():
    assert parse_version("1.2.3+45") == (1, 2, 3)
    assert parse_version("garbage") is None
    assert is_older("1.9.0", "1.10.0")
    assert is_older("2.0", "2.0.1")
    assert not is_older("2.0.0", "2.0")
    assert not is_older("not-a-version", "2.0.0")
    assert not is_older("1.0.0", "")


def test_config_is_public_and_per_platform():
    policy("android")
    policy("ios", "3.0.0")
    client = APIClient()
    response = client.get("/api/v1/app-config/?platform=ios")
    assert response.status_code == 200
    data = response.json().get("data", response.json())
    assert data["min_version"] == "3.0.0"
    assert data["store_url"] == "https://store.example/app"
    assert client.get("/api/v1/app-config/?platform=web").status_code == 400
    # No policy row yet: nothing is enforced.
    AppVersionPolicy.objects.all().delete()
    cache.clear()
    data = client.get("/api/v1/app-config/?platform=android").json()
    assert (data.get("data", data))["min_version"] == ""


def test_an_old_build_gets_426_in_the_request_language():
    policy()
    client = APIClient()
    response = client.get(
        "/api/v1/pages/terms/",
        HTTP_X_APP_VERSION="1.9.9",
        HTTP_X_APP_PLATFORM="android",
        HTTP_ACCEPT_LANGUAGE="ar",
    )
    assert response.status_code == 426
    body = response.json()
    assert body["code"] == "upgrade_required"
    assert body["min_version"] == "2.0.0"
    assert body["store_url"] == "https://store.example/app"
    assert "تحديث" in body["detail"]


def test_current_unknown_and_header_less_requests_pass():
    policy()
    client = APIClient()
    for headers in (
        {"HTTP_X_APP_VERSION": "2.0.0", "HTTP_X_APP_PLATFORM": "android"},
        {"HTTP_X_APP_VERSION": "1.0.0", "HTTP_X_APP_PLATFORM": "ios"},
        {"HTTP_X_APP_VERSION": "1.0.0"},
        {},
    ):
        assert client.get("/api/v1/pages/terms/", **headers).status_code != 426
    old = client.get(
        "/api/v1/app-config/?platform=android",
        HTTP_X_APP_VERSION="1.0.0",
        HTTP_X_APP_PLATFORM="android",
    )
    assert old.status_code == 200
