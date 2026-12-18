"""Force-update policy: the public config endpoint and the 426 gate.

A request that names its build (``X-App-Version`` and ``X-App-Platform``) and
is older than the platform's minimum gets 426. A request that names no build is
let through, so builds that predate the header keep working.
"""

import re

from django.core.cache import cache
from django.http import JsonResponse
from rest_framework import permissions
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import AppVersionPolicy
from .renderers import GenericJsonRenderer

CACHE_SECONDS = 60
PLATFORMS = {choice for choice, _label in AppVersionPolicy.Platform.choices}
MESSAGES = {
    "ar": "يجب تحديث التطبيق للمتابعة.",
    "en": "Update the app to continue.",
}


def parse_version(value):
    """``'1.2.3+45'`` -> ``(1, 2, 3)``; None when it is not a version."""
    match = re.fullmatch(r"\s*(\d+(?:\.\d+){0,3})(?:[-+].*)?", value or "")
    if not match:
        return None
    return tuple(int(part) for part in match.group(1).split("."))


def is_older(version, minimum):
    current, floor = parse_version(version), parse_version(minimum)
    if current is None or floor is None:
        return False
    width = max(len(current), len(floor))
    pad = lambda parts: parts + (0,) * (width - len(parts))  # noqa: E731
    return pad(current) < pad(floor)


def policy_for(platform):
    key = f"app-version-policy:{platform}"
    data = cache.get(key)
    if data is None:
        row = AppVersionPolicy.objects.filter(platform=platform).first()
        data = {
            "min_version": row.min_version if row else "",
            "latest_version": row.latest_version if row else "",
            "store_url": row.store_url if row else "",
        }
        cache.set(key, data, CACHE_SECONDS)
    return data


class AppConfigAPIView(APIView):
    """What the app needs at launch: the minimum build and where to update."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    renderer_classes = [GenericJsonRenderer]

    def get(self, request):
        platform = request.query_params.get("platform", "").lower()
        if platform not in PLATFORMS:
            return Response({"platform": "Use android or ios."}, status=400)
        return Response(policy_for(platform))


class AppVersionMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        version = request.headers.get("X-App-Version", "")
        platform = request.headers.get("X-App-Platform", "").lower()
        path = request.path_info
        if (
            version
            and platform in PLATFORMS
            and path.startswith("/api/v1/")
            and not path.startswith("/api/v1/app-config/")
            and not path.startswith("/api/v1/admin/")
        ):
            policy = policy_for(platform)
            if is_older(version, policy["min_version"]):
                language = (
                    "ar"
                    if getattr(request, "LANGUAGE_CODE", "en").startswith("ar")
                    else "en"
                )
                return JsonResponse(
                    {
                        "detail": MESSAGES[language],
                        "code": "upgrade_required",
                        **policy,
                    },
                    status=426,
                )
        return self.get_response(request)
