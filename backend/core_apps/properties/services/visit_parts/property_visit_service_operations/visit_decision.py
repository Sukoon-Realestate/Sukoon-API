"""VisitDecision operations owned by PropertyVisitService."""

from django.db import transaction
from django.utils import timezone
from django.utils.translation import gettext_lazy as _
from rest_framework.exceptions import PermissionDenied, ValidationError
from ....models import PropertyVisit
from ..logger import logger
from ...viewing_commands import notify


class VisitDecisionMixin:
    @classmethod
    @transaction.atomic
    def update_visit_status(cls, user, visit_obj, status):
        """
        Updates the status of a property visit request.
        """
        if status == PropertyVisit.Status.CONFIRMED:
            return cls.accept_visit(user=user, visit_obj=visit_obj)

        visit_obj = (
            PropertyVisit.objects.select_for_update(of=("self",))
            .select_related("property", "property__owner", "property__city", "tenant")
            .get(pk=visit_obj.pk)
        )

        if status == PropertyVisit.Status.CANCELED:
            # Only tenant can cancel the visit
            from ...viewing_access import participant

            if visit_obj.tenant != user or not participant(visit_obj, user):
                raise PermissionDenied(
                    _("You do not have permission to cancel this visit.")
                )
            if visit_obj.status in [
                PropertyVisit.Status.CANCELED,
                PropertyVisit.Status.REJECTED,
            ]:
                raise ValidationError(
                    _("This visit has already been canceled or rejected.")
                )
            if (
                visit_obj.participant_decisions.exists()
                or visit_obj.rental_invitations.exists()
            ):
                from ...post_visit_decision_parts.linked_invitation import (
                    DecisionConflict,
                )

                raise DecisionConflict(
                    "Attendance and existing commitments must be handled through their own continuation.",
                    "attendance_recorded",
                )
            visit_obj.status = status
            visit_obj.save(update_fields=["status", "updated_at"])
            notify(visit_obj, status)
            return visit_obj

        elif status == PropertyVisit.Status.REJECTED:
            # Only owner can confirm/reject the visit
            if visit_obj.property.owner != user:
                raise PermissionDenied(
                    _(
                        "You do not have permission to confirm or reject this visit request."
                    )
                )
            if visit_obj.status != PropertyVisit.Status.PENDING:
                raise ValidationError(
                    _(
                        f"Cannot change status from {visit_obj.status} to {status}. "
                        "Only pending requests can be confirmed or rejected."
                    )
                )
            visit_obj.status = status
            visit_obj.save(update_fields=["status", "updated_at"])
            notification = None

            # * Notify tenant on accept (T-NOTIF-01/02) or reject
            try:
                from core_apps.notifications.models import Notification
                from core_apps.notifications.services import NotificationService

                owner_name = visit_obj.property.owner.get_full_name or "المالك"
                notification = NotificationService.create_notification(
                    user=visit_obj.tenant,
                    send_push=False,
                    notification_type=Notification.NotificationType.VISIT_REJECTED,
                    title="تم رفض طلب الزيارة",
                    body=f"نعتذر، لم يتمكن {owner_name} من قبول طلب الزيارة.",
                    category="حجز زيارة",
                    icon_type="cancel",
                    data={
                        "workspace": (
                            "company"
                            if visit_obj.company_id
                            else (
                                "student"
                                if visit_obj.academic_plan_id
                                or visit_obj.context_kind == "group"
                                else visit_obj.renter_workspace
                            )
                        ),
                        "visit_id": str(visit_obj.id),
                        "property_id": str(visit_obj.property.id),
                    },
                )
            except Exception as exc:
                logger.error("Failed to notify tenant of visit status update: %s", exc)

            notify(visit_obj, status, notification)
            return visit_obj

        else:
            raise ValidationError(_("Invalid status transition requested."))

    @classmethod
    @transaction.atomic
    def accept_visit(cls, user, visit_obj, *, agreed_by_tenant=False):
        """Atomically accept a visit and persist its reciprocal contact grant.

        The owner accepts the tenant's time; when the owner suggested the time,
        the tenant's agreement (agreed_by_tenant) confirms it on the owner's behalf.
        """
        from ...viewing_dates import awaiting

        visit = (
            PropertyVisit.objects.select_for_update(of=("self",))
            .select_related("property", "property__owner", "property__city", "tenant")
            .get(pk=visit_obj.pk)
        )
        if visit.property.owner != user:
            raise PermissionDenied(
                _("You do not have permission to accept this visit.")
            )
        if awaiting(visit) == "tenant" and not agreed_by_tenant:
            raise ValidationError(
                _("Wait for the tenant to answer the time you suggested.")
            )
        if visit.accepted_at:
            return visit
        if visit.status == PropertyVisit.Status.CONFIRMED:
            raise ValidationError(_("This visit has already been confirmed."))
        if visit.status != PropertyVisit.Status.PENDING:
            raise ValidationError(_("Only pending visit requests can be accepted."))

        visit.status = PropertyVisit.Status.CONFIRMED
        visit.accepted_at = timezone.now()
        visit.save(update_fields=["status", "accepted_at", "updated_at"])

        from core_apps.chat.models import Conversation
        from core_apps.notifications.models import Notification
        from core_apps.notifications.services import NotificationService

        conversation = (
            Conversation.objects.filter(
                participant_set__user=user,
                kind="direct",
                direct_context_key__isnull=False,
                workspace_contexts__user=visit.tenant,
                workspace_contexts__workspace=(
                    "student"
                    if visit.academic_plan_id or visit.context_kind == "group"
                    else visit.renter_workspace
                ),
            )
            .filter(participant_set__user=visit.tenant)
            .first()
        )
        owner_name = visit.property.owner.get_full_name or "المالك"
        notification_data = {
            "workspace": (
                "company"
                if visit.company_id
                else (
                    "student"
                    if visit.academic_plan_id or visit.context_kind == "group"
                    else visit.renter_workspace
                )
            ),
            "visit_id": str(visit.id),
            "property_id": str(visit.property.id),
            "address": (
                f"{getattr(visit.property.city, 'name', str(visit.property.city))}"
                f" - {visit.property.district or visit.property.title}"
            ),
            "action_label": "عرض الزيارة",
            "action_type": "view_visit",
            "target_id": str(visit.id),
        }
        if conversation:
            notification_data["conversation_id"] = str(conversation.id)
        title = "تم قبول طلب زيارتك"
        body = f"وافق المالك {owner_name} على طلب الزيارة. تواصل مع المالك داخل محادثة سكون للحفاظ على خصوصيتك وتوثيق اتفاقك."
        recipient = visit.tenant
        if agreed_by_tenant:
            # The tenant just agreed to the owner's time; tell the owner instead.
            tenant_name = visit.tenant.get_full_name or visit.tenant.email.split("@")[0]
            recipient = visit.property.owner
            title = "تم تأكيد موعد المعاينة"
            body = f"وافق {tenant_name} على الموعد الذي اقترحته لمعاينة {visit.property.title}."
            notification_data["workspace"] = "owner"
        notification = NotificationService.create_notification(
            user=recipient,
            notification_type=Notification.NotificationType.VISIT_ACCEPTED,
            title=title,
            body=body,
            category="حجز زيارة",
            icon_type="check_circle",
            data=notification_data,
            send_push=False,
        )
        notify(visit, "accepted", notification)
        return visit

    @classmethod
    @transaction.atomic
    def reject_visit(cls, user, visit_obj, reason=None, custom_reason=None):
        """Owner rejects a pending visit request with an optional reason."""
        return cls.update_visit_status(
            user=user,
            visit_obj=visit_obj,
            status=PropertyVisit.Status.REJECTED,
        )
