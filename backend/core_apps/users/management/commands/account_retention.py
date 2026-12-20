"""Privacy operations preview and bounded, staff-authorized exceptions."""
import json
from datetime import timedelta
from types import SimpleNamespace
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone
from core_apps.users.models import User, AccountClosureRequest, AccountRetentionHold
from core_apps.users.services import account_retention


class Command(BaseCommand):
    help = 'Preview privacy work; --apply executes it. Legacy requests are not backfilled.'

    def add_arguments(self, parser):
        parser.add_argument('--apply', action='store_true')
        parser.add_argument('--limit', type=int, default=100)
        parser.add_argument('--hold-request')
        parser.add_argument('--release-hold')
        parser.add_argument('--actor')
        parser.add_argument('--category', choices=['identity', 'contract_finance', 'dispute', 'security'])
        parser.add_argument('--reason')
        parser.add_argument('--explanation')
        parser.add_argument('--review-in-days', type=int, default=30)

    def handle(self, **options):
        if not 1 <= options['limit'] <= 1000:
            raise CommandError('Limit must be between 1 and 1000.')
        if options['hold_request'] or options['release_hold']:
            if not options['apply']:
                raise CommandError('Retention changes require --apply.')
            if not options['actor'] or (options['hold_request'] and options['release_hold']):
                raise CommandError('Specify one hold action and an authorized --actor email.')
            actor = User.objects.get(email=options['actor'])
            request = SimpleNamespace(user=actor)
            if options['hold_request']:
                if not all(options[k] for k in ['category', 'reason', 'explanation']):
                    raise CommandError('Category, reason and user explanation are required.')
                hold = account_retention.retain(request, options['hold_request'],
                    category=options['category'], reason=options['reason'],
                    user_explanation=options['explanation'],
                    review_due_at=timezone.now() + timedelta(days=options['review_in_days']))
            else:
                hold = account_retention.release(request, options['release_hold'])
            self.stdout.write(json.dumps({'hold_id': str(hold.id), 'released': bool(hold.released_at)}))
            return
        result = account_retention.process(limit=options['limit'], apply=options['apply'])
        result['apply'] = options['apply']
        result['overdue_hold_reviews'] = AccountRetentionHold.objects.filter(
            released_at__isnull=True, review_due_at__lte=timezone.now()).count()
        result['outstanding_closure_reviews'] = AccountClosureRequest.objects.filter(
            active=True, privacy_due_at__lte=timezone.now()).count()
        self.stdout.write(json.dumps(result))
