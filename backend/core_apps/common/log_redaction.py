"""Keep bearer credentials out of server logs.

The chat socket authenticates with ``/ws/chat/?token=<JWT>``, and uvicorn logs
the full path with its query string on every handshake and request. Anyone who
can read the platform logs could replay a live access token.
"""

import logging
import re

_SECRET_PARAM = re.compile(
    r"(?P<key>(?:^|[?&;\s])(?:token|access|access_token|refresh|refresh_token)=)[^&;\s\"']+",
    re.IGNORECASE,
)
REDACTED = "[redacted]"
SERVER_LOGGERS = ("uvicorn.error", "uvicorn.access", "gunicorn.access")


def redact(text):
    return _SECRET_PARAM.sub(lambda m: m.group("key") + REDACTED, text)


class QueryTokenRedactionFilter(logging.Filter):
    def filter(self, record):
        if isinstance(record.msg, str):
            record.msg = redact(record.msg)
        if isinstance(record.args, tuple):
            record.args = tuple(redact(a) if isinstance(a, str) else a for a in record.args)
        elif isinstance(record.args, dict):
            record.args = {k: redact(v) if isinstance(v, str) else v for k, v in record.args.items()}
        return True


def install():
    """Attach the filter to the server loggers once (idempotent)."""
    for name in SERVER_LOGGERS:
        logger = logging.getLogger(name)
        if not any(isinstance(f, QueryTokenRedactionFilter) for f in logger.filters):
            logger.addFilter(QueryTokenRedactionFilter())
