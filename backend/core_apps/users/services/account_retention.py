"""Retryable privacy work; never approves closure or erases obligations."""
from datetime import timedelta
import logging
from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from ..models import (User, AccountClosureRequest, AccountClosureNotice,
                      AccountProfileErasureFile, AccountRetentionHold)

logger = logging.getLogger(__name__)


@transaction.atomic
def retain(request, identity, *, category, reason, user_explanation, review_due_at):
    from .account_closure import require_reviewer
    actor = require_reviewer(request, lock=True)
    item = AccountClosureRequest.objects.select_for_update().get(id=identity)
    if category not in dict(AccountRetentionHold._meta.get_field('category').choices):
        raise ValidationError('Unsupported retention category.')
    if not reason.strip() or not user_explanation.strip():
        raise ValidationError('A reason and user-facing explanation are required.')
    now = timezone.now()
    if not now < review_due_at <= now + timedelta(days=90):
        raise ValidationError('Review must be scheduled within 90 days.')
    return AccountRetentionHold.objects.create(request=item, category=category,
        reason=reason, user_explanation=user_explanation,
        review_due_at=review_due_at, created_by=actor)


@transaction.atomic
def release(request, hold_id):
    from .account_closure import require_reviewer
    actor = require_reviewer(request, lock=True)
    target = AccountRetentionHold.objects.get(id=hold_id)
    AccountClosureRequest.objects.select_for_update().get(pk=target.request_id)
    target = AccountRetentionHold.objects.select_for_update().get(id=hold_id)
    if target.released_at is None:
        target.released_at = timezone.now()
        target.released_by = actor
        target.save(update_fields=['released_at', 'released_by', 'updated_at'])
    return target


def _erase_identity(item, now):
    from cloudinary.models import CloudinaryField
    from core_apps.admin_api.models import KYCSubmission
    from core_apps.profiles.models import ProfileMediaUpload
    submissions = KYCSubmission.objects.filter(profile__user=item.user)
    for snapshot in submissions.values_list('evidence_snapshot', flat=True):
        for field in ('avatar', 'id_face', 'id_back', 'confirmation_selfi'):
            value = snapshot.get(field)
            if not value:
                continue
            asset = CloudinaryField().to_python(value)
            if not asset or not asset.public_id:
                raise ValueError('Unrecognized identity asset reference')
            storage_type = asset.type or ('upload' if field == 'avatar' else 'authenticated')
            owned = ProfileMediaUpload.objects.filter(user=item.user,
                public_id=asset.public_id, storage_type=storage_type).exists()
            AccountProfileErasureFile.objects.get_or_create(request=item,
                public_id=asset.public_id, storage_type=storage_type,
                defaults={'held_reason': '' if owned else 'unverified_provenance'})
    # Sole audited privacy exception to immutable evidence. Keep outcome/time;
    # remove PII atomically with durable provider-erasure work.
    submissions.update(evidence_snapshot={}, evidence_digest='',
        submission_fingerprint='', document_decisions={}, notes='', rejection_reason='')
    item.identity_erased_at = now
    item.save(update_fields=['identity_erased_at', 'updated_at'])


def minimize_security(item, now):
    user = item.user
    from ..models import AuthSession, SecurityNotice, SensitiveAuthorization
    from core_apps.notifications.models import Notification
    notices = SecurityNotice.objects.filter(event__user=user)
    notification_ids = list(notices.values_list('notification_id', flat=True))
    notices.update(email_to='', notification=None)
    Notification.objects.filter(pk__in=notification_ids).delete()
    AuthSession.objects.filter(user=user).update(device_model='', os_version='', app_version='', client_platform='')
    SensitiveAuthorization.objects.filter(user=user).update(code_hash='', proof_digest='', provider_challenge='')
    item.decisions.update(reason='', blockers=[])
    item.reason = item.decision_reason = ''
    item.security_minimized_at = now
    item.save(update_fields=['reason', 'decision_reason', 'security_minimized_at', 'updated_at'])


def process(*, limit=100, now=None, apply=True):
    now = now or timezone.now()
    report = {'overdue': 0, 'identity_erased': 0, 'held': 0, 'failed': 0,
              'contact_redacted': 0, 'security_minimized': 0}
    # Legacy requests have no due date and require explicit operator backfill.
    ids = list(AccountClosureRequest.objects.filter(privacy_due_at__lte=now)
        .filter(Q(active=True, overdue_notified_at__isnull=True) |
                Q(status='completed', identity_erased_at__isnull=True))
        .order_by('updated_at').values_list('pk', 'user_id')[:limit])
    for identity, user_id in ids:
        try:
            with transaction.atomic():
                user = User.objects.select_for_update().get(pk=user_id)
                item = AccountClosureRequest.objects.select_for_update().get(pk=identity)
                if item.active:
                    report['overdue'] += 1
                    if apply:
                        from .account_closure import erase_private_preferences
                        erase_private_preferences(user)
                        logger.warning('Account closure SLA overdue: %s', item.pk)
                        item.overdue_notified_at = now
                        item.save(update_fields=['overdue_notified_at', 'updated_at'])
                    continue
                if item.status != 'completed' or not user.closed_at or user.is_active:
                    continue
                if item.retention_holds.filter(category='identity', released_at__isnull=True).exists():
                    report['held'] += 1
                    if apply:
                        item.save(update_fields=['updated_at'])
                    continue
                if item.identity_erased_at is None:
                    if apply:
                        _erase_identity(item, now)
                    report['identity_erased'] += 1
        except Exception:
            report['failed'] += 1
            logger.exception('Account privacy work failed for request %s', identity)
            if apply:
                AccountClosureRequest.objects.filter(pk=identity).update(updated_at=now)
    cutoff = now - timedelta(days=settings.ACCOUNT_CLOSURE_CONTACT_RETENTION_DAYS)
    notices = AccountClosureNotice.objects.filter(
        decision__request__privacy_due_at__isnull=False,
        decision__request__status='completed', decision__request__completed_at__lte=cutoff,
    ).exclude(email_to='')
    report['contact_redacted'] = notices.count()
    if apply:
        notices.update(email_to='')
    security_cutoff = now - timedelta(days=settings.ACCOUNT_SECURITY_DETAIL_RETENTION_DAYS)
    ids = list(AccountClosureRequest.objects.filter(privacy_due_at__isnull=False,
        status='completed', completed_at__lte=security_cutoff, security_minimized_at__isnull=True)
        .order_by('updated_at').values_list('pk', 'user_id')[:limit])
    for identity, user_id in ids:
        with transaction.atomic():
            user = User.objects.select_for_update().get(pk=user_id)
            item = AccountClosureRequest.objects.select_for_update().get(pk=identity)
            if user.is_active or not user.closed_at or item.security_minimized_at:
                continue
            if item.retention_holds.filter(category='security', released_at__isnull=True).exists():
                report['held'] += 1
                if apply:
                    item.save(update_fields=['updated_at'])
                continue
            if apply:
                minimize_security(item, now)
            report['security_minimized'] += 1
    report['hold_reviews_overdue'] = AccountRetentionHold.objects.filter(released_at__isnull=True, review_due_at__lte=now).count()
    return report
