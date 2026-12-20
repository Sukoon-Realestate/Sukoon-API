"""Run beside the API in its existing service; PostgreSQL leases allow replicas."""

import logging
import signal
import threading
import time
from datetime import timedelta
from django.core.management.base import BaseCommand
from django.db import close_old_connections
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from core_apps.chat.moderation.queue import process_one
from core_apps.chat.models import (
    ChatModerationInput,
    ChatMediaAnalysis,
    ChatModerationCase,
    ChatModerationAppeal,
    ChatModerationBatch,
)

logger = logging.getLogger(__name__)

# Matches the general worker's deliver-notification-push schedule. Without it a
# deployment that runs only this process queues pushes but never sends them.
PUSH_INTERVAL_SECONDS = 5


def deliver_push_queue():
    """Queue claimed chat notices, then send due device deliveries.

    Device rows are claimed in the database, so a separate Celery beat running
    the same dispatch cannot send a delivery twice.
    """
    from core_apps.chat.services.group_outbox import deliver_pushes
    from core_apps.notifications.services.push_delivery import dispatch

    try:
        deliver_pushes(limit=20)
        dispatch()
    except Exception:
        # The API process stops when this worker exits; the rows stay queued.
        logger.exception("Push delivery cycle failed; deliveries remain queued.")


def purge():
    now = timezone.now()
    # Long outages must not retain raw model inputs indefinitely or produce
    # week-old automatic sanctions. Invalidate only leases that are no longer live.
    with transaction.atomic():
        for batch in (
            ChatModerationBatch.objects.select_for_update(skip_locked=True)
            .filter(
                created_at__lt=now - timedelta(days=7), state__in=["running", "retry"]
            )
            .filter(Q(lease_until__lte=now) | Q(lease_until__isnull=True))[:100]
        ):
            batch.state = "failed"
            batch.diagnostics = {"code": "input_expired"}
            batch.lease_token = None
            batch.save()
            ChatModerationInput.objects.filter(pk__in=batch.input_ids).update(
                state="failed", ciphertext=""
            )
        ChatModerationInput.objects.filter(
            state="pending", created_at__lt=now - timedelta(days=7)
        ).update(state="failed", ciphertext="")
    # Never remove inputs belonging to an active/retrying batch. Closed case
    # evidence has its own longer clock. Active appeals/reviews do not expire.
    ChatModerationInput.objects.filter(created_at__lt=now - timedelta(days=7)).exclude(
        state__in=["pending", "claimed"]
    ).update(ciphertext="")
    ChatMediaAnalysis.objects.filter(created_at__lt=now - timedelta(days=7)).delete()
    ChatModerationCase.objects.filter(
        state="warning",
        created_at__lt=now - timedelta(days=30),
        resolved_at__isnull=True,
    ).update(resolved_at=now)
    cases = ChatModerationCase.objects.filter(resolved_at__lt=now - timedelta(days=90))
    ChatModerationAppeal.objects.filter(case__in=cases).update(ciphertext="")
    cases.update(evidence_ciphertext="")


class Command(BaseCommand):
    help = (
        "Review dirty rental conversations; no polling of idle chats or unread counts."
    )

    def add_arguments(self, parser):
        parser.add_argument("--once", action="store_true")

    def handle(self, *args, **options):
        stop = threading.Event()
        for signum in (signal.SIGINT, signal.SIGTERM):
            signal.signal(signum, lambda *_: stop.set())
        last_purge = None
        next_maintenance = None
        while not stop.is_set():
            close_old_connections()
            if next_maintenance is None or time.monotonic() >= next_maintenance:
                worked = process_one()
                from core_apps.chat.moderation.notifications import deliver_pending
                from core_apps.chat.services.group_outbox import drain_outbox

                deliver_pending()
                drain_outbox(limit=20)
                if last_purge is None or timezone.now() - last_purge >= timedelta(
                    minutes=10
                ):
                    purge()
                    # Privacy processing is isolated from financial/business tasks
                    # and only enrolls requests carrying the new policy due date.
                    from core_apps.users.tasks import process_account_retention
                    try:
                        process_account_retention()
                    except Exception:
                        logger.exception("Account retention cycle failed; work remains pending.")
                    last_purge = timezone.now()
                from core_apps.chat.moderation.policy import mode

                next_maintenance = time.monotonic() + (
                    60 if mode() == "off" else (1 if worked else 5)
                )
            deliver_push_queue()
            if options["once"]:
                return
            stop.wait(
                max(
                    0,
                    min(PUSH_INTERVAL_SECONDS, next_maintenance - time.monotonic()),
                )
            )
