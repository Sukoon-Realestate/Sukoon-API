"""Signed erasure tombstones must be stored separately from database backups.

Run restore enforcement before exposing a restored database to API/workers.
Signatures provide integrity, not confidentiality; keep files private.
"""
from datetime import datetime
from uuid import UUID
from django.core import signing
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from ..models import User, AccountClosureRequest
from .account_closure import _erase_profile
from .account_retention import _erase_identity, minimize_security

SALT = 'sukoon.account-erasure-manifest.v1'


def export():
    entries = []
    for item in AccountClosureRequest.objects.filter(status='completed',
            privacy_due_at__isnull=False).select_related('user').iterator():
        if item.user.closed_at and not item.user.is_active:
            entries.append({'user_id': str(item.user.id), 'request_id': str(item.id),
                'closed_at': item.user.closed_at.isoformat(),
                'privacy_due_at': item.privacy_due_at.isoformat(),
                'identity_erased': bool(item.identity_erased_at),
                'security_minimized': bool(item.security_minimized_at)})
    return signing.dumps({'version': 1, 'entries': entries}, salt=SALT, compress=True)


def enforce(value, *, apply=False):
    # Verify and validate the complete manifest before making the first write.
    data = signing.loads(value, salt=SALT)
    if not isinstance(data, dict) or data.get('version') != 1 or not isinstance(data.get('entries'), list):
        raise ValidationError('Unsupported erasure manifest.')
    entries = data['entries']
    for row in entries:
        UUID(row['user_id'])
        UUID(row['request_id'])
        for field in ['closed_at', 'privacy_due_at']:
            datetime.fromisoformat(row[field])
        if type(row['identity_erased']) is not bool or type(row['security_minimized']) is not bool:
            raise ValidationError('Invalid erasure manifest flags.')
    report = {'matched': 0, 'missing': 0, 'applied': 0}
    for row in entries:
        with transaction.atomic():
            user = User.objects.select_for_update().filter(id=row['user_id']).first()
            if user is None:
                report['missing'] += 1
                continue
            report['matched'] += 1
            if not apply:
                continue
            existing = AccountClosureRequest.objects.filter(id=row['request_id']).first()
            if existing and existing.user_id != user.pk:
                raise ValidationError('Erasure request ownership mismatch.')
            # An old open request cannot resurrect already erased personal data.
            AccountClosureRequest.objects.filter(user=user, active=True).update(active=False, status='withdrawn')
            item, _ = AccountClosureRequest.objects.get_or_create(id=row['request_id'],
                defaults={'user': user, 'status': 'completed', 'active': False})
            item.status = 'completed'
            item.active = False
            item.completed_at = datetime.fromisoformat(row['closed_at'])
            item.privacy_due_at = datetime.fromisoformat(row['privacy_due_at'])
            item.save()
            _erase_profile(user, user, item)
            User.objects.filter(pk=user.pk).update(closed_at=datetime.fromisoformat(row['closed_at']))
            # A hold in an older backup cannot restore evidence already erased
            # according to a newer, verified tombstone.
            if row['identity_erased']:
                _erase_identity(item, timezone.now())
            if row['security_minimized']:
                minimize_security(item, timezone.now())
            report['applied'] += 1
    return report
