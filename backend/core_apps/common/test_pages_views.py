import pytest
from django.urls import reverse
from rest_framework import status


@pytest.mark.django_db
@pytest.mark.usefixtures('public_content_pages')
class TestStaticPagesAPI:
    def test_about_us_page_default_en(self, api_client):
        url = reverse("page-about-us")
        res = api_client.get(url)
        assert res.status_code == status.HTTP_200_OK
        data = res.json()["data"]
        assert data["slug"] == "about-us"
        assert data["title"] == "About Sokoun"
        assert data["language"] == "en"
        assert data["content_format"] == "plain_text"
        assert "Sokoun" in data["content"]

    def test_about_us_page_arabic_via_query_param(self, api_client):
        url = f"{reverse('page-about-us')}?lang=ar"
        res = api_client.get(url)
        assert res.status_code == status.HTTP_200_OK
        data = res.json()["data"]
        assert data["language"] == "ar"
        assert data["title"] == "عن سكون"

    def test_privacy_policy_page(self, api_client):
        url = reverse("page-privacy-policy")
        res = api_client.get(url)
        assert res.status_code == status.HTTP_200_OK
        data = res.json()["data"]
        assert data["slug"] == "privacy-policy"
        assert data["title"] == "Privacy at Sokoun"

    def test_terms_page(self, api_client):
        url = reverse("page-terms")
        res = api_client.get(url)
        assert res.status_code == status.HTTP_200_OK
        data = res.json()["data"]
        assert data["slug"] == "terms"
        assert data["title"] == "Sokoun Terms of Use"

    def test_nonexistent_page_returns_404(self, api_client):
        url = reverse("page-dynamic", kwargs={"slug": "nonexistent-page"})
        res = api_client.get(url)
        assert res.status_code == status.HTTP_404_NOT_FOUND


@pytest.mark.django_db
@pytest.mark.usefixtures('public_content_pages')
@pytest.mark.parametrize('language', ['ar', 'en'])
def test_privacy_retention_policy_is_shared_with_mobile_and_website(api_client, language):
    import json
    from pathlib import Path
    from django.conf import settings
    source = Path(settings.BASE_DIR) / 'core_apps/users/privacy_policy.json'
    policy = json.loads(source.read_text())[language]
    response = api_client.get(reverse('page-privacy-policy'), HTTP_ACCEPT_LANGUAGE=language)
    assert response.status_code == 200
    data = response.json()['data']
    assert policy['timing'] in data['content']
    assert policy['retention'] in data['content']
    website = Path(settings.BASE_DIR).parent / 'frontend/landing/src/i18n/account-retention-policy.json'
    assert json.loads(website.read_text())[language] == policy
