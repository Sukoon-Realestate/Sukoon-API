"""Stable public imports for tasks.

Implementation modules separate domain responsibilities without changing routes.
"""

from celery import shared_task
from .services.transition_network.jobs import process_transition_match
from .services.housing_tenders.jobs import process_tender_packages
from .services.housing_scenarios.jobs import calculate as calculate_housing_scenario
from .services.advanced_housing_jobs import recover_jobs, purge_private_inputs
from datetime import timedelta
from django.db import models, transaction
from django.utils import timezone
from .models import (
    OwnerOnboardingSession,
    RentalInventoryDayLock,
    SigningSession,
    TenancyInvitation,
    BillingPeriod,
    PaymentAttempt,
    ProviderWebhookEvent,
    RentInvoice,
    RentalEvidence,
    RentalPayout,
    RentalChange,
    ChangeSigningSession,
    Lease,
    RefundRequest,
    RentalDocument,
    PrivateAccessRevocation,
)
from .providers import get_rental_provider
from .services.rental_phase2 import RentalConflict
from .services.rental_phase3 import issue_invoice, process_provider_event

from .tasks_parts.expire_rental_sources_and_holds import (
    process_commute_search,
    process_planning_jobs,
    expire_rental_sources_and_holds,
    reconcile_rental_provider_sessions,
    run_rental_billing_cycle,
    reconcile_ambiguous_rental_payments,
)
from .tasks_parts.process_rental_changes import (
    scan_rental_evidence,
    reconcile_approved_payouts,
    process_rental_changes,
)
from .tasks_parts.process_rental_closure import (
    process_rental_closure,
)
from .tasks_parts.rent_payment_notifications import process_rent_payment_notifications
from .tasks_parts.rental_statement_delivery import generate_requested_rental_statements


@shared_task
def expire_purchase_services():
    from .services.commerce_expiration import expire

    return expire(kinds=("subscription", "promotion"))


@shared_task
def reconcile_reviews():
    from .services.reputation.tasks import reconcile

    return reconcile()


@shared_task
def reconcile_hosted_checkout():
    import io
    import logging

    from django.core.management import call_command

    # The general worker also serves notifications; keep provider IO bounded.
    # Celery logs a task's stdout as WARNING; this routine minute summary is INFO.
    out = io.StringIO()
    call_command("reconcile_paymob_payments", limit=1, stdout=out)
    logging.getLogger(__name__).info(out.getvalue().strip())


@shared_task(acks_late=True)
def reconcile_signing_documents():
    from .services.signing_jobs import drain
    return drain(limit=1)


@shared_task(acks_late=True)
def reconcile_advanced_execution():
    from .services.advanced_execution.progress import reconcile_progress

    return reconcile_progress()

from .experience.quality import analyze as analyze_listing_quality, purge_snapshots

from .experience.suggestions import record_suggestions, purge_interactions

# Preserve the existing public import surface, including compatibility seams.
__all__ = [
    'shared_task',
    'process_transition_match',
    'process_tender_packages',
    'calculate_housing_scenario',
    'recover_jobs',
    'purge_private_inputs',
    'timedelta',
    'models',
    'transaction',
    'timezone',
    'OwnerOnboardingSession',
    'RentalInventoryDayLock',
    'SigningSession',
    'TenancyInvitation',
    'BillingPeriod',
    'PaymentAttempt',
    'ProviderWebhookEvent',
    'RentInvoice',
    'RentalEvidence',
    'RentalPayout',
    'RentalChange',
    'ChangeSigningSession',
    'Lease',
    'RefundRequest',
    'RentalDocument',
    'PrivateAccessRevocation',
    'get_rental_provider',
    'RentalConflict',
    'issue_invoice',
    'process_provider_event',
    'process_commute_search',
    'process_planning_jobs',
    'expire_rental_sources_and_holds',
    'reconcile_rental_provider_sessions',
    'run_rental_billing_cycle',
    'reconcile_ambiguous_rental_payments',
    'scan_rental_evidence',
    'reconcile_approved_payouts',
    'process_rental_changes',
    'process_rental_closure',
    'process_rent_payment_notifications',
    'generate_requested_rental_statements',
    'expire_purchase_services',
    'reconcile_reviews',
    'reconcile_hosted_checkout',
    'reconcile_signing_documents',
    'reconcile_advanced_execution',
    'analyze_listing_quality',
    'purge_snapshots',
    'record_suggestions',
    'purge_interactions',
]
