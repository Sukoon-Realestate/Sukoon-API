"""Request-scoped closure projections; no cross-request/private authority cache."""
from ..models import AccountClosureDecision, AccountProfileErasureFile, AccountRetentionHold
from ..read_pages import prepare_history
from .closure_blockers import blockers_for_users


def prepare_projections(items, *, page=None):
    items = list(items)
    facts = blockers_for_users([item.user for item in items if item.active])
    pending_files = list(AccountProfileErasureFile.objects.filter(
        request_id__in=[item.pk for item in items], deleted_at__isnull=True,
    ).values_list("request_id", "held_reason")) if items else []
    pending = {identity for identity, _ in pending_files}
    file_holds = {}
    for identity, reason in pending_files:
        if reason:
            file_holds.setdefault(identity, set()).add(reason)
    holds = {}
    for hold in AccountRetentionHold.objects.filter(request_id__in=[i.pk for i in items], released_at__isnull=True):
        holds.setdefault(hold.request_id, []).append(hold)
    for item in items:
        item.prepared_retention_holds = holds.get(item.pk, [])
        item.prepared_file_holds = sorted(file_holds.get(item.pk, set()))
        item.prepared_blockers = facts.get(item.user_id, [])
        item.prepared_erasure = item.pk in pending
    return prepare_history(items, AccountClosureDecision, "request", page=page)
