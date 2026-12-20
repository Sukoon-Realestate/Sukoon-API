from datetime import timedelta
from types import SimpleNamespace
from unittest.mock import patch
import pytest
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError
from core_apps.admin_api.models import KYCSubmission
from core_apps.profiles.models import Profile, record_profile_upload
from core_apps.users.models import AccountClosureRequest, AccountProfileErasureFile, AccountClosureNotice
from core_apps.users.services import account_retention as retention
from core_apps.users.services.closure_delivery import erase_files, deliver
from .test_account_closure import submit, decision, reviewer, listing

pytestmark = pytest.mark.django_db


def closed(user, reviewer):
    value = submit(user)
    decision(reviewer, value)
    return AccountClosureRequest.objects.get(id=value['id'])


def evidence(user, owned=True):
    profile = Profile.objects.get(user=user)
    profile.id_face = 'image/authenticated/v1/identity/front.jpg'
    profile.save(update_fields=['id_face'])
    profile.refresh_from_db()
    if owned:
        record_profile_upload(user, 'id_face', profile.id_face)
    return KYCSubmission.objects.create(profile=profile, status='approved',
        reviewed_at=timezone.now(), evidence_snapshot={'national_id': 'private-id',
        'full_name': 'Private Name', 'id_face': profile.id_face.get_prep_value()},
        evidence_digest='private-digest', notes='private reviewer note')


def test_target_date_and_overdue_do_not_bypass_review(user):
    from core_apps.features.models import SearchAlert
    alert = SearchAlert.objects.create(user=user, name='Private search', cadence='daily', filters={'city': 'private'})
    value = submit(user)
    item = AccountClosureRequest.objects.get(id=value['id'])
    assert timezone.now() + timedelta(days=29) < item.privacy_due_at < timezone.now() + timedelta(days=31)
    result = retention.process(now=item.privacy_due_at + timedelta(seconds=1))
    assert result['overdue'] == 1
    alert.refresh_from_db()
    assert alert.filters == {} and alert.name == '' and not alert.enabled
    user.refresh_from_db()
    assert user.is_active and user.closed_at is None
    assert AccountClosureRequest.objects.get(pk=item.pk).overdue_notified_at


def test_due_identity_erasure_preserves_result_and_retries_provider(user, reviewer):
    kyc = evidence(user)
    item = closed(user, reviewer)
    assert retention.process(now=item.privacy_due_at - timedelta(seconds=1))['identity_erased'] == 0
    report = retention.process(now=item.privacy_due_at)
    assert report['identity_erased'] == 1
    kyc.refresh_from_db()
    assert kyc.evidence_snapshot == {} and kyc.notes == '' and kyc.evidence_digest == ''
    assert kyc.status == 'approved' and kyc.reviewed_at
    assert retention.process(now=item.privacy_due_at)['identity_erased'] == 0
    with patch('cloudinary.uploader.destroy', side_effect=OSError('offline')):
        assert erase_files() == 0
    with patch('cloudinary.uploader.destroy', return_value={'result':'ok'}) as destroy:
        assert erase_files() == 1
        assert destroy.call_args.kwargs['type'] == 'authenticated'
        assert erase_files() == 0


def test_unproven_media_is_not_destroyed(user, reviewer):
    evidence(user, owned=False)
    item = closed(user, reviewer)
    retention.process(now=item.privacy_due_at)
    assert AccountProfileErasureFile.objects.get().held_reason == 'unverified_provenance'
    from core_apps.users.services.account_closure import projection
    assert projection(item)['file_erasure_exceptions'] == ['unverified_provenance']
    with patch('cloudinary.uploader.destroy') as destroy:
        assert erase_files() == 0
        destroy.assert_not_called()


def test_hold_requires_staff_and_explanation_and_blocks_until_released(user, reviewer):
    kyc = evidence(user)
    item = closed(user, reviewer)
    args = dict(category='identity', reason='Dispute evidence requested',
        user_explanation='Identity evidence is needed for your open dispute.',
        review_due_at=timezone.now()+timedelta(days=10))
    with pytest.raises(PermissionDenied):
        retention.retain(SimpleNamespace(user=user), item.id, **args)
    with pytest.raises(ValidationError):
        retention.retain(SimpleNamespace(user=reviewer), item.id, **{**args, 'review_due_at':timezone.now()+timedelta(days=91)})
    hold = retention.retain(SimpleNamespace(user=reviewer), item.id, **args)
    # An elapsed review deadline never silently releases a legal exception.
    assert retention.process(now=item.privacy_due_at)['held'] == 1
    kyc.refresh_from_db()
    assert kyc.evidence_snapshot
    retention.release(SimpleNamespace(user=reviewer), hold.id)
    assert retention.process(now=item.privacy_due_at)['identity_erased'] == 1


def test_dry_run_and_failure_are_retryable(user, reviewer):
    kyc = evidence(user)
    item = closed(user, reviewer)
    assert retention.process(now=item.privacy_due_at, apply=False)['identity_erased'] == 1
    kyc.refresh_from_db()
    assert kyc.evidence_snapshot
    with patch.object(retention, '_erase_identity', side_effect=RuntimeError('provider unavailable')):
        assert retention.process(now=item.privacy_due_at)['failed'] == 1
    item.refresh_from_db()
    assert item.identity_erased_at is None
    assert retention.process(now=item.privacy_due_at)['identity_erased'] == 1


def test_old_requests_are_not_implicitly_enrolled(user, reviewer):
    kyc = evidence(user)
    item = closed(user, reviewer)
    AccountClosureRequest.objects.filter(pk=item.pk).update(privacy_due_at=None)
    retention.process(now=timezone.now()+timedelta(days=200))
    kyc.refresh_from_db()
    assert kyc.evidence_snapshot


def test_contact_minimization_and_delivery(user, reviewer):
    item = closed(user, reviewer)
    with patch('core_apps.users.services.closure_delivery.send_mail', return_value=1):
        assert deliver() > 0
    assert not AccountClosureNotice.objects.exclude(email_to='').exists()
    AccountClosureNotice.objects.update(email_to='old@example.invalid', email_sent_at=None)
    retention.process(now=item.completed_at+timedelta(days=31))
    assert not AccountClosureNotice.objects.exclude(email_to='').exists()
    with patch('core_apps.users.services.closure_delivery.send_mail') as send:
        assert deliver() == 0
        send.assert_not_called()


def test_nonessential_saved_data_removed_at_closure(user, reviewer, listing):
    from core_apps.properties.models import PropertyFavorite, SavedProperty
    from core_apps.notifications.models import DeviceToken, Notification
    PropertyFavorite.objects.create(user=user, property=listing)
    SavedProperty.objects.create(user=user, property=listing)
    DeviceToken.objects.create(user=user, token='test-private-token')
    Notification.objects.create(user=user, title='private note')
    closed(user, reviewer)
    assert not PropertyFavorite.objects.filter(user=user).exists()
    assert not SavedProperty.objects.filter(user=user).exists()
    assert not DeviceToken.objects.filter(user=user).exists()
    assert not Notification.objects.filter(user=user).exists()


def test_security_minimization_preserves_minimal_audit_history(user, reviewer):
    item = closed(user, reviewer)
    assert retention.process(now=item.completed_at+timedelta(days=89))['security_minimized'] == 0
    assert retention.process(now=item.completed_at+timedelta(days=91))['security_minimized'] == 1
    item.refresh_from_db()
    assert item.reason == item.decision_reason == ''
    assert item.decisions.exists()
    assert not item.decisions.exclude(reason='').exists()


def test_signed_restore_manifest_reapplies_erasure_and_rejects_tampering(user, reviewer):
    from django.core import signing
    from core_apps.users.services import erasure_manifest
    kyc = evidence(user)
    item = closed(user, reviewer)
    retention.process(now=item.completed_at+timedelta(days=91))
    manifest = erasure_manifest.export()
    # Simulate restoring a database that predates erasure.
    type(user).objects.filter(pk=user.pk).update(is_active=True, email='restored@example.invalid', first_name='Private')
    KYCSubmission.objects.filter(pk=kyc.pk).update(evidence_snapshot={'national_id': 'restored-secret'})
    assert erasure_manifest.enforce(manifest)['applied'] == 0
    user.refresh_from_db()
    assert user.is_active
    with pytest.raises(signing.BadSignature):
        erasure_manifest.enforce(manifest+'corruption', apply=True)
    assert erasure_manifest.enforce(manifest, apply=True)['applied'] == 1
    user.refresh_from_db()
    kyc.refresh_from_db()
    assert not user.is_active and not user.has_usable_password()
    assert user.email.endswith('@account.invalid')
    assert kyc.evidence_snapshot == {}
