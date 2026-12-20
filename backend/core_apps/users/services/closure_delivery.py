"""Durable delivery/erasure work; none of these retries executes a business command."""

from django.conf import settings
from django.core.mail import send_mail
from django.db import transaction
from django.utils import timezone
from ..models import AccountClosureNotice, AccountProfileErasureFile


def deliver(limit=100, *, scheduled_only=False):
    count = 0
    notices = AccountClosureNotice.objects.all()
    if scheduled_only:
        notices = notices.filter(decision__request__privacy_due_at__isnull=False)
    for identity in list(
        notices.filter(email_sent_at__isnull=True, attempts__lt=5).exclude(email_to="")
        .order_by("created_at")
        .values_list("pk", flat=True)[:limit]
    ):
        with transaction.atomic():
            item = (
                AccountClosureNotice.objects.select_for_update()
                .select_related("decision__request")
                .get(pk=identity)
            )
            if item.email_sent_at or item.attempts >= 5:
                continue
            decision = item.decision
            completed = decision.action == "completed"
            body = (
                (
                    "اكتمل إغلاق حسابك. حُفظت السجلات اللازمة للالتزامات السابقة وفق صلاحياتها. / "
                    "Your account is closed. Required records of previous obligations remain protected.\n"
                    "إذا كنت قد استخدمت تسجيل الدخول باستخدام Apple وما زال التطبيق مدرجًا، يمكنك إزالة وصوله. / "
                    "If you used Sign in with Apple and the app is still listed, you can remove its access: "
                    "https://account.apple.com/sign-in-with-apple"
                )
                if completed
                else (
                    "تم تحديث طلب حذف الحساب. يمكنك متابعة الحالة والسجل من إعدادات الحساب. / "
                    "Your closure request changed. Review account settings for its current status and history."
                )
            )
            item.attempts += 1
            try:
                accepted = send_mail(
                    "متابعة طلب حذف الحساب / Account closure",
                    body,
                    settings.DEFAULT_FROM_EMAIL,
                    [item.email_to],
                    fail_silently=False,
                )
            except Exception:
                accepted = 0
            if accepted == 1:
                item.email_sent_at = timezone.now()
                item.email_to = ""
                count += 1
            item.save()
    return count


def erase_files(limit=100, *, scheduled_only=False):
    import cloudinary.uploader

    count = 0
    files = AccountProfileErasureFile.objects.all()
    if scheduled_only:
        files = files.filter(request__privacy_due_at__isnull=False, request__status="completed")
    for identity in list(
        files.filter(deleted_at__isnull=True, held_reason="")
        .order_by("updated_at")
        .values_list("pk", flat=True)[:limit]
    ):
        with transaction.atomic():
            item = AccountProfileErasureFile.objects.select_for_update().get(
                pk=identity
            )
            if item.deleted_at or item.held_reason:
                continue
            # A1-01: recheck provenance at the moment of deletion (also covers items
            # queued before receipts existed). Unproven assets are held, never destroyed.
            from core_apps.profiles.models import ProfileMediaUpload

            if not ProfileMediaUpload.objects.filter(
                user_id=item.request.user_id,
                public_id=item.public_id,
                storage_type=item.storage_type,
            ).exists():
                item.held_reason = "unverified_provenance"
                item.save(update_fields=["held_reason", "updated_at"])
                continue
            item.attempts += 1
            try:
                result = cloudinary.uploader.destroy(
                    item.public_id,
                    resource_type="image",
                    type=item.storage_type,
                    invalidate=True,
                )
            except Exception:
                result = {}
            if result.get("result") in {"ok", "not found"}:
                item.deleted_at = timezone.now()
                item.public_id = ""
                count += 1
            item.save()
    return count
