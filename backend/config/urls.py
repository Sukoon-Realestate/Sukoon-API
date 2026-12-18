from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from core_apps.users.views import PasswordResetConfirmView
from django.conf.urls.static import static
from django.views.generic import RedirectView
from drf_yasg import openapi
from drf_yasg.views import get_schema_view
from rest_framework import permissions

from core_apps.properties.views import PropertyListAPIView
from core_apps.common.runtime_views import HealthView
from core_apps.common import paymob_views
from core_apps.common.app_version import AppConfigAPIView
from core_apps.common.paymob_checkout import TestCheckoutView
from core_apps.virtual_tours.viewer_views import TourViewerView
from core_apps.common.app_associations import (
    AndroidAssetLinksView,
    AppleAppSiteAssociationView,
)


schema_view = get_schema_view(
    openapi.Info(
        title="Sukoon API",
        default_version="v1",
        description="Sukoon Real Estate API.",
        contact=openapi.Contact("zeyadslama23@gmail.com"),
        license=openapi.License("MIT License"),
    ),
    public=True,
    permission_classes=[permissions.AllowAny],
)


urlpatterns = [
    path("tours/", TourViewerView.as_view(), name="virtual-tour-viewer-shell"),
    path(
        "tours/assets/<str:filename>",
        TourViewerView.as_view(),
        name="virtual-tour-viewer-asset",
    ),
    path(
        "api/v1/payments/paymob/test-checkout/",
        TestCheckoutView.as_view(),
        name="paymob-test-checkout",
    ),
    path(
        "api/v1/payments/paymob/webhook/",
        paymob_views.PaymobWebhookView.as_view(),
        name="paymob-webhook",
    ),
    path(
        "api/v1/payments/paymob/return/",
        paymob_views.PaymobReturnView.as_view(),
        name="paymob-return",
    ),
    path("health/", HealthView.as_view(), name="runtime-health"),
    path(
        ".well-known/assetlinks.json",
        AndroidAssetLinksView.as_view(),
        name="android-asset-links",
    ),
    path(
        ".well-known/apple-app-site-association",
        AppleAppSiteAssociationView.as_view(),
        name="apple-app-site-association",
    ),
    path(
        "password-reset/<str:uid>/<str:token>/",
        PasswordResetConfirmView.as_view(),
        name="password_reset_confirm",
    ),
    path("password-reset/<str:uid>/<str:token>", PasswordResetConfirmView.as_view()),
    # The bare API host sends browsers to the website; the API reference lives at /docs/.
    path(
        "",
        RedirectView.as_view(url=settings.PUBLIC_SITE_URL, permanent=False),
        name="public-site-redirect",
    ),
    path("docs/", schema_view.with_ui("redoc", cache_timeout=0), name="schema-redoc"),
    path("api/v1/auth/", include("core_apps.users.urls")),
    path("api/v1/auth/", include("core_apps.users.rest_urls")),
    path("api/v1/profiles/", include("core_apps.profiles.urls")),
    path(
        "api/v1/homepage/", PropertyListAPIView.as_view(), name="property-homepage-list"
    ),
    path("api/v1/properties/", include("core_apps.properties.urls")),
    path("api/v1/", include("core_apps.virtual_tours.urls")),
    path("api/v1/notifications/", include("core_apps.notifications.urls")),
    path("api/v1/chat/", include("core_apps.chat.urls")),
    path("api/v1/app-config/", AppConfigAPIView.as_view(), name="app-config"),
    path("api/v1/pages/", include("core_apps.common.pages_urls")),
    path("api/v1/support/", include("core_apps.support.urls")),
    path("api/v1/features/v1/", include("core_apps.features.urls")),
    path("api/v1/advertising/v1/", include("core_apps.advertising.urls")),
    path("api/v1/admin/", include("core_apps.admin_api.urls")),
    path(settings.ADMIN_URL, admin.site.urls),
]


admin.site.site_header = "Sukoon Admin"
admin.site.site_title = "Sukoon Admin"
admin.site.index_title = "Site administration"

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
