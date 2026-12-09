"""The public API schema (redoc root, ``/?format=openapi``) must always render."""

import pytest
from rest_framework.views import APIView
from rest_framework.viewsets import ViewSetMixin

from config import urls


@pytest.mark.django_db
def test_openapi_schema_renders(client):
    response = client.get("/?format=openapi")

    assert response.status_code == 200, response.content[:500]
    assert response.json()["swagger"] == "2.0"


def _views(patterns):
    for pattern in patterns:
        if hasattr(pattern, "url_patterns"):
            yield from _views(pattern.url_patterns)
        else:
            cls = getattr(pattern.callback, "cls", None)
            if cls is not None:
                yield cls


def test_plain_api_views_do_not_shadow_viewset_action():
    # DRF reserves ``action`` for ViewSets; drf_yasg treats a non-ViewSet
    # with a custom ``action`` as a ViewSet route and fails schema generation.
    offenders = sorted(
        f"{cls.__module__}.{cls.__name__}"
        for cls in set(_views(urls.urlpatterns))
        if issubclass(cls, APIView)
        and not issubclass(cls, ViewSetMixin)
        and getattr(cls, "action", None) is not None
    )

    assert offenders == []
