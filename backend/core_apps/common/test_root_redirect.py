import pytest
from django.conf import settings
from django.urls import resolve, reverse


@pytest.mark.django_db
def test_api_root_forwards_to_public_site(client):
    response = client.get("/")

    assert response.status_code == 302
    assert response["Location"] == settings.PUBLIC_SITE_URL == "https://sukoon.rent/"


def test_api_reference_moved_to_docs():
    # Rendering ReDoc needs the collected static manifest, which only deploys build.
    assert reverse("schema-redoc") == "/docs/"
    assert resolve("/docs/").url_name == "schema-redoc"
