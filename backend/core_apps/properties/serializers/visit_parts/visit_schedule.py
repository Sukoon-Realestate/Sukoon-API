"""The viewing time a request carries, as both parties' request pages show it."""

from datetime import datetime

from ...models import PropertyVisit
from ...services.viewing_dates import awaiting, public_projection
from .tenant_visit_request_serializer import _format_full_date, _format_time_clock


def _window_label(start, end, lang):
    if end is None:
        return _format_time_clock(start, lang)
    return f"{_format_time_clock(start, lang)} – {_format_time_clock(end, lang)}"


def _clock(value):
    return datetime.strptime(value, "%H:%M").time()


def _entry(item, lang):
    day = datetime.strptime(item["date"], "%Y-%m-%d").date()
    return {
        **item,
        "day_label": _format_full_date(day, lang),
        "window_label": _window_label(_clock(item["start"]), _clock(item["end"]), lang),
    }


def schedule_projection(visit: PropertyVisit, lang: str, *, include_dates=False):
    """None for requests made before viewing dates (timing agreed in chat)."""
    if not visit.schedule_source or visit.visit_date is None or visit.visit_time is None:
        return None
    data = {
        "date": visit.visit_date.isoformat(),
        "start": visit.visit_time.strftime("%H:%M"),
        "end": visit.visit_end_time.strftime("%H:%M") if visit.visit_end_time else None,
        "day_label": _format_full_date(visit.visit_date, lang),
        "window_label": _window_label(visit.visit_time, visit.visit_end_time, lang),
        "source": visit.schedule_source,
        "from_owner_dates": visit.schedule_source == "availability",
        "awaiting": awaiting(visit),
        "history": [_entry(item, lang) for item in visit.schedule_history],
        "timezone": "Africa/Cairo",
    }
    if include_dates:
        public = public_projection(visit.property)
        data["owner_dates"] = [_entry(item, lang) for item in public["dates"]]
        data["owner_note"] = public["note"]
    return data
