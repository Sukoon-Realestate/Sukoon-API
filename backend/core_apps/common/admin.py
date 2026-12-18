from django.contrib import admin
from django.contrib.contenttypes.admin import GenericTabularInline
from .models import AppVersionPolicy, ContentView


@admin.register(ContentView)
class ContentViewAdmin(admin.ModelAdmin):
    list_display = ["content_object", "user", "viewer_ip", "created_at"]


@admin.register(AppVersionPolicy)
class AppVersionPolicyAdmin(admin.ModelAdmin):
    list_display = ["platform", "min_version", "latest_version", "updated_at"]

    def save_model(self, request, obj, form, change):
        super().save_model(request, obj, form, change)
        from django.core.cache import cache

        cache.delete(f"app-version-policy:{obj.platform}")


class ContentViewInline(GenericTabularInline):
    model = ContentView
    extra = 0
    readonly_fields = ["user", "viewer_ip", "created_at"]


from . import content_admin  # noqa: E402,F401
