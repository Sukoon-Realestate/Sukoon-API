"""Owner viewing dates and the request time negotiation."""

from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from core_apps.common.renderers import GenericJsonRenderer
from ..services.viewing_dates import read_viewing_dates, schedule_command, set_viewing_dates


class OwnerViewingDatesAPIView(APIView):
    """GET the property's viewing windows; PUT 1-5 upcoming windows and a note."""

    http_method_names = ["get", "put", "options"]
    name = "Owner Viewing Dates"
    permission_classes = [IsAuthenticated]
    renderer_classes = [GenericJsonRenderer]

    def get(self, request, property_id):
        return Response(read_viewing_dates(request.user, property_id))

    def put(self, request, property_id):
        return Response(
            set_viewing_dates(request.user, property_id, request.data, auth=request.auth)
        )


class VisitScheduleAPIView(APIView):
    """POST {action: counter|accept, expected_revision, availability_slot_id |
    proposed_time {date, start, end}, note}. Returns the actor's request detail."""

    http_method_names = ["post", "options"]
    name = "Visit Schedule"
    permission_classes = [IsAuthenticated]
    renderer_classes = [GenericJsonRenderer]

    def post(self, request, id):
        from ..serializers.visit_parts.owner_visit_request_detail_serializer import (
            OwnerVisitRequestDetailSerializer,
        )
        from ..serializers.visit_parts.tenant_visit_request_serializer import (
            TenantVisitRequestDetailSerializer,
        )

        visit = schedule_command(request.user, id, request.data)
        serializer = (
            OwnerVisitRequestDetailSerializer
            if visit.property.owner_id == request.user.pk
            else TenantVisitRequestDetailSerializer
        )
        return Response(serializer(visit, context={"request": request}).data)
