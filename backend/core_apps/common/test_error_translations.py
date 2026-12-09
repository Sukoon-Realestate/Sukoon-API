"""Every user-facing backend message must exist in both Arabic and English."""

import ast
import re
from pathlib import Path

import pytest

from core_apps.common.translation import translate_message

APPS = Path(__file__).resolve().parents[1]
ERROR_CALL = re.compile(
    r"(Error|Exception|Denied|NotFound|Conflict|Invalid|Failed|Unavailable|"
    r"Throttled|Forbidden|Rejected)$"
)
MESSAGE_KEYS = {"message", "detail", "error"}
GETTEXT = {"_", "gettext", "gettext_lazy", "_lazy"}
ARABIC = re.compile(r"[؀-ۿ]")


def _call_name(node):
    return getattr(node.func, "id", None) or getattr(node.func, "attr", "") or ""


def _literals(node):
    if isinstance(node, ast.Dict):
        for value in node.values:
            yield from _literals(value)
    elif isinstance(node, (ast.List, ast.Tuple)):
        for item in node.elts:
            yield from _literals(item)
    elif isinstance(node, ast.Call) and _call_name(node) in GETTEXT and node.args:
        yield from _literals(node.args[0])
    elif isinstance(node, ast.Constant) and isinstance(node.value, str):
        yield node.value


def _message_literals():
    for path in APPS.rglob("*.py"):
        relative = path.relative_to(APPS).as_posix()
        if (
            "/tests/" in f"/{relative}"
            or "/migrations/" in relative
            or "/management/" in relative
            or path.name.startswith("test_")
            or "translation" in path.name
        ):
            continue
        for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
            values = []
            if isinstance(node, ast.Call):
                if ERROR_CALL.search(_call_name(node)) and node.args:
                    values.extend(_literals(node.args[0]))
                values.extend(
                    value
                    for keyword in node.keywords
                    if keyword.arg in ("detail", "message")
                    for value in _literals(keyword.value)
                )
            elif isinstance(node, ast.Dict):
                values.extend(
                    value
                    for key, value in zip(node.keys, node.values)
                    if isinstance(key, ast.Constant) and key.value in MESSAGE_KEYS
                    for value in _literals(value)
                )
            for value in values:
                yield value, f"{relative}:{node.lineno}"


def _is_english_sentence(text):
    return (
        " " in text.strip()
        and re.search(r"[A-Za-z]{3}", text)
        and not ARABIC.search(text)
        and not re.fullmatch(r"[a-z_.]+", text)
    )


def test_every_english_message_has_an_arabic_translation():
    missing = sorted(
        {
            f"{where}: {text}"
            for text, where in _message_literals()
            if _is_english_sentence(text) and translate_message(text, "ar") == text
        }
    )
    assert missing == [], (
        "Add Arabic translations to core_apps/common/error_translations.py:\n"
        + "\n".join(missing)
    )


def test_every_arabic_message_has_an_english_translation():
    missing = sorted(
        {
            f"{where}: {text}"
            for text, where in _message_literals()
            if ARABIC.search(text) and translate_message(text, "en") == text
        }
    )
    assert missing == [], (
        "Add English translations to core_apps/common/error_translations.py:\n"
        + "\n".join(missing)
    )


@pytest.mark.parametrize(
    ("message", "expected"),
    [
        ("Marked 3 notifications as read.", "تم تحديد 3 إشعارات كمقروءة."),
        ("An integer between 1 and 20 is required.", "يلزم عدد صحيح بين 1 و20."),
        (
            "A property cannot have more than 15 images.",
            "لا يمكن أن يحتوي العقار على أكثر من 15 صورة.",
        ),
        (
            "Enter the Egyptian mobile-wallet number (11 digits).",
            "أدخل رقم المحفظة الإلكترونية المصرية (11 رقمًا).",
        ),
        # Django/DRF built-ins come from gettext even without an active language.
        ("This field is required.", "هذا الحقل مطلوب."),
    ],
)
def test_arabic_messages(message, expected):
    assert translate_message(message, "ar") == expected


@pytest.mark.parametrize(
    ("message", "expected"),
    [
        ("الحد الأقصى للمرفقات هو 5 صور.", "You can attach at most 5 images."),
        (
            "يجب أن يتراوح طول نص الرد بين 1 و4000 حرف.",
            "The reply must be between 1 and 4000 characters.",
        ),
        (
            "راجع طلب حذف الحساب من إعدادات الحساب. / Use the account closure review in account settings.",
            "Use the account closure review in account settings.",
        ),
    ],
)
def test_english_messages(message, expected):
    assert translate_message(message, "en") == expected


def test_bilingual_messages_show_one_language_to_arabic_users():
    assert (
        translate_message(
            "راجع طلب حذف الحساب من إعدادات الحساب. / Use the account closure review in account settings.",
            "ar",
        )
        == "راجع طلب حذف الحساب من إعدادات الحساب."
    )


@pytest.mark.django_db
def test_admin_api_errors_follow_the_requested_language(client):
    arabic = client.get("/api/v1/admin/dashboard/", HTTP_ACCEPT_LANGUAGE="ar")
    english = client.get("/api/v1/admin/dashboard/", HTTP_ACCEPT_LANGUAGE="en")

    assert arabic.status_code == english.status_code == 401
    assert ARABIC.search(arabic.json()["message"])
    assert not ARABIC.search(english.json()["message"])
    assert arabic["Content-Language"] == "ar"
