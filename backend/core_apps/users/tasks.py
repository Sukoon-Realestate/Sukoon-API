from celery import shared_task


@shared_task(name="core_apps.users.tasks.deliver_security_notices")
def deliver_security_notices():
    from .services.apple_grants import revoke_detached_grants
    from .services.security_notices import deliver

    from .services.closure_delivery import deliver as deliver_closure, erase_files

    return {"security": deliver(), "closure": deliver_closure(), "erased_files": erase_files(),
            "revoked_apple_grants": revoke_detached_grants()}


@shared_task(name="core_apps.users.tasks.process_account_retention")
def process_account_retention():
    from .services.account_retention import process
    from .services.closure_delivery import erase_files, deliver
    result = process()
    result['erased_files'] = erase_files(scheduled_only=True)
    result['delivered_notices'] = deliver(scheduled_only=True)
    return result
