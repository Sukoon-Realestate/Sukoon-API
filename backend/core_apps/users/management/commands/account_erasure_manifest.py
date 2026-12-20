import json
import os
from pathlib import Path
from django.core.management.base import BaseCommand, CommandError
from core_apps.users.services import erasure_manifest


class Command(BaseCommand):
    help = 'Export private signed tombstones, or enforce them on an offline restored database.'

    def add_arguments(self, parser):
        group = parser.add_mutually_exclusive_group(required=True)
        group.add_argument('--export', dest='export_path')
        group.add_argument('--restore', dest='restore_path')
        parser.add_argument('--apply', action='store_true')

    def handle(self, **options):
        if options['export_path']:
            value = erasure_manifest.export()
            # Do not overwrite the last known-good manifest accidentally.
            try:
                descriptor = os.open(options['export_path'], os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
            except OSError as error:
                raise CommandError('Choose a new private output file.') from error
            with os.fdopen(descriptor, 'w') as output:
                output.write(value)
            self.stdout.write('Signed manifest exported; store it outside database backups.')
        else:
            result = erasure_manifest.enforce(Path(options['restore_path']).read_text(), apply=options['apply'])
            self.stdout.write(json.dumps({**result, 'apply': options['apply']}))
