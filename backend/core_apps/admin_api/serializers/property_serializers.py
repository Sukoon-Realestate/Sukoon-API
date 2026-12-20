from core_apps.admin_api.property_pricing import admin_list_price
from rest_framework import serializers
from django.utils import timezone
from core_apps.properties.models import Property
from core_apps.common.models import ContentView
from django.contrib.contenttypes.models import ContentType


class AdminPropertyItemSerializer(serializers.ModelSerializer):
    owner = serializers.SerializerMethodField()
    owner_id = serializers.SerializerMethodField()
    type = serializers.SerializerMethodField()
    status = serializers.SerializerMethodField()
    price = serializers.SerializerMethodField()
    views = serializers.SerializerMethodField()
    time = serializers.SerializerMethodField()
    imagesCount = serializers.SerializerMethodField()
    riskLevel = serializers.SerializerMethodField()
    location = serializers.SerializerMethodField()

    class Meta:
        model = Property
        fields = [
            "id",
            "title",
            "owner",
            "owner_id",
            "type",
            "status",
            "price",
            "views",
            "time",
            "imagesCount",
            "riskLevel",
            "location",
            "is_verified",
            "district_pending_review",
            "created_at",
        ]
        read_only_fields = fields

    def get_location(self, obj):
        return "، ".join(part.strip() for part in (obj.district, obj.city.name if obj.city else "") if part and part.strip())

    def get_owner(self, obj):
        return obj.owner.get_full_name or obj.owner.email

    def get_owner_id(self, obj):
        return str(obj.owner.id)

    def get_type(self, obj):
        from django.utils.translation import get_language
        from core_apps.properties.catalog_labels import property_type_label
        from core_apps.common.locale_middleware import resolve_request_language

        request = self.context.get("request")
        language = resolve_request_language(request) if request else get_language()
        return (
            property_type_label(obj.property_type, language)
            if obj.property_type
            else "غير محدد"
        )

    def get_status(self, obj):
        status_map = {
            Property.Status.VERIFIED: "مقبول",
            Property.Status.UNDER_REVIEW: "قيد المراجعة",
            Property.Status.NEEDS_REVISION: "تعديل",
            Property.Status.HIDDEN: "مخفي",
            Property.Status.AWAITING_AVAILABILITY: "بانتظار مواعيد المعاينة",
        }
        return (
            "محظور"
            if obj.moderation_blocked
            else status_map.get(obj.status, "قيد المراجعة")
        )

    def get_price(self, obj):
        return admin_list_price(obj)

    def get_views(self, obj):
        if hasattr(obj, "views_count"):
            return obj.views_count
        content_type = ContentType.objects.get_for_model(Property)
        views = ContentView.objects.filter(
            content_type=content_type, object_id=obj.pkid
        ).count()
        return views

    def get_time(self, obj):
        delta = timezone.now() - obj.created_at
        if delta.days > 0:
            return f"منذ {delta.days} يوم"
        hours = delta.seconds // 3600
        if hours > 0:
            return f"منذ {hours} ساعة"
        mins = delta.seconds // 60
        return f"منذ {mins} دقيقة" if mins > 0 else "منذ لحظات"

    def get_imagesCount(self, obj):
        return obj.images_count if hasattr(obj, "images_count") else obj.images.count()

    def get_riskLevel(self, obj):
        images_count = self.get_imagesCount(obj)
        if images_count == 0:
            return "عالي الخطر"
        elif images_count < 3:
            return "متوسط الخطر"
        return "منخفض الخطر"


class AdminPropertyActionSerializer(serializers.Serializer):
    expected_version = serializers.RegexField(r"^[a-f0-9]{64}$")
    reason = serializers.CharField(
        required=False, allow_blank=True, default="", max_length=2000
    )
    internal_note = serializers.CharField(
        required=False, allow_blank=True, default="", max_length=4000
    )


class AdminPropertyDistrictSerializer(serializers.Serializer):
    """Reviewer decision on a district the owner typed."""

    expected_version = serializers.RegexField(r"^[a-f0-9]{64}$")
    mode = serializers.ChoiceField(choices=["create", "link"])
    name = serializers.CharField(
        required=False, allow_blank=True, default="", max_length=100
    )
    district_id = serializers.UUIDField(required=False, allow_null=True, default=None)

    def validate(self, attrs):
        if attrs["mode"] == "link" and not attrs["district_id"]:
            raise serializers.ValidationError(
                {"district_id": "Choose an available district in the listing's city."}
            )
        return attrs
