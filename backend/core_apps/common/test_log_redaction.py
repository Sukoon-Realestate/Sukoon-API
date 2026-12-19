import logging

from core_apps.common import log_redaction

JWT = "eyJhbGciOiJIUzI1NiJ9.eyJ1c2VyX2lkIjoiYSJ9.sig-_Part"


def _render(logger_name, msg, args):
    record = logging.LogRecord(logger_name, logging.INFO, __file__, 1, msg, args, None)
    for f in logging.getLogger(logger_name).filters:
        f.filter(record)
    return record.getMessage(), record


def test_websocket_handshake_line_hides_token():
    log_redaction.install()
    text, _ = _render(
        "uvicorn.error",
        '%s - "WebSocket %s" [accepted]',
        ("('1.2.3.4', 0)", f"/ws/chat/?token={JWT}"),
    )
    assert JWT not in text
    assert '"WebSocket /ws/chat/?token=[redacted]" [accepted]' in text


def test_access_line_keeps_other_params_and_arg_shape():
    log_redaction.install()
    text, record = _render(
        "uvicorn.access",
        '%s - "%s %s HTTP/%s" %d',
        ("1.2.3.4:0", "GET", f"/api/v1/x/?page=2&access_token={JWT}&refresh=r1&q=a", "1.1", 200),
    )
    assert JWT not in text and "r1" not in text
    assert "page=2&access_token=[redacted]&refresh=[redacted]&q=a" in text
    # uvicorn's AccessFormatter unpacks five positional args.
    assert len(record.args) == 5 and record.args[4] == 200


def test_unrelated_params_untouched_and_install_idempotent():
    log_redaction.install()
    log_redaction.install()
    logger = logging.getLogger("uvicorn.access")
    assert sum(isinstance(f, log_redaction.QueryTokenRedactionFilter) for f in logger.filters) == 1
    assert log_redaction.redact("/p/?tokens_left=3&mytoken=x") == "/p/?tokens_left=3&mytoken=x"
