"""Turn a tenant's own words into the real property-search filters.

This parser needs no provider: it reads the maintained location and property
type catalogs, understands Egyptian Arabic and English phrasing, and reports
what it understood (as labelled chips) and which words it could not use.
"""

import re
from dataclasses import dataclass, field
from core_apps.properties.catalog_labels import (
    LOCATIONS,
    PROPERTY_TYPES,
    location_label,
    property_type_label,
)
from core_apps.properties.models import City, District, Governorate, PropertyType

_MARKS = re.compile(r"[ً-ْٰـ‌-‏‪-‮⁦-⁩]")
_LETTERS = str.maketrans(
    "أإآٱةىؤئ٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹",
    "ااااهيوي01234567890123456789",
)
_TOKEN = re.compile(r"[^\s.,،؛;:!?؟\-–—/\\()\[\]{}\"'«»+*|]+")


def normalize(value):
    return _MARKS.sub("", str(value)).translate(_LETTERS).casefold()


def _forms(token):
    """A token with its usual attached Arabic prefixes removed."""
    forms = {token}
    for prefix in ("وال", "بال", "فال", "كال", "لل", "ال"):
        if token.startswith(prefix) and len(token) > len(prefix) + 1:
            forms.add(token[len(prefix) :])
    for prefix in ("و", "ب", "ف", "ل", "ك"):
        if token.startswith(prefix) and len(token) > 2:
            rest = token[1:]
            forms.add(rest)
            if rest.startswith("ال") and len(rest) > 3:
                forms.add(rest[2:])
    return forms


def _phrase(text):
    words = [normalize(x) for x in _TOKEN.findall(text)]
    return tuple(
        w[2:] if w.startswith("ال") and len(w) > 3 else w for w in words if w
    )


@dataclass
class _Text:
    raw: list
    forms: list
    used: set = field(default_factory=set)

    @classmethod
    def read(cls, text):
        text = re.sub(r"(?<=\d)[,٬](?=\d{3}\b)", "", normalize(text))
        raw = _TOKEN.findall(text)
        return cls(raw, [_forms(x) for x in raw])

    def find(self, phrase, start=0):
        n = len(phrase)
        for i in range(start, len(self.raw) - n + 1):
            if all(phrase[k] in self.forms[i + k] for k in range(n)):
                yield i, i + n

    def free(self, a, b):
        return not any(i in self.used for i in range(a, b))

    def take(self, a, b):
        self.used.update(range(a, b))


def _first(text, phrases):
    """Earliest free occurrence of any phrase: (start, end) or None."""
    hits = [
        (a, -(b - a), b)
        for p in phrases
        for a, b in text.find(_phrase(p))
        if text.free(a, b)
    ]
    if not hits:
        return None
    a, _, b = min(hits)
    return a, b


# -- vocabulary ---------------------------------------------------------------

TYPE_WORDS = {
    "apartment": ("شقة", "شقه", "شقق", "apartment", "apartments", "flat", "flats"),
    "studio": ("استوديو", "ستوديو", "استديو", "studio"),
    "villa": ("فيلا", "فيلة", "فلل", "villa"),
    "duplex": ("دوبلكس", "دبلكس", "duplex"),
    "penthouse": ("بنتهاوس", "بنت هاوس", "penthouse"),
    "roof": ("روف", "roof"),
    "house": ("بيت", "منزل", "house"),
    "chalet": ("شاليه", "شالية", "chalet"),
    "office": ("مكتب", "office"),
}
SCOPE_WORDS = {
    "bed": ("سرير", "bed", "beds"),
    "room": ("غرفة", "غرفه", "اوضة", "اوضه", "أوضة", "room"),
}
NUMBER_WORDS = {
    "واحد": 1, "واحدة": 1, "one": 1,
    "اتنين": 2, "اثنين": 2, "two": 2,
    "تلات": 3, "تلاتة": 3, "ثلاث": 3, "ثلاثة": 3, "three": 3,
    "اربع": 4, "أربع": 4, "اربعة": 4, "أربعة": 4, "four": 4,
    "خمس": 5, "خمسة": 5, "five": 5,
}
_COUNTS = {normalize(k): v for k, v in NUMBER_WORDS.items()}
ROOM_NOUNS = ("غرف", "غرفة", "غرفه", "اوض", "اوضة", "اوضه", "bedroom", "bedrooms", "rooms", "br")
PAIR_ROOMS = ("غرفتين", "اوضتين", "أوضتين")
PERIOD_WORDS = {
    "monthly": ("شهري", "شهريا", "في الشهر", "بالشهر", "كل شهر", "monthly", "per month", "a month", "month"),
    "daily": ("يومي", "يوميا", "في اليوم", "باليوم", "في الليلة", "بالليلة", "الليلة", "daily", "per day", "a day", "per night", "a night", "night"),
    "weekly": ("اسبوعي", "في الاسبوع", "بالاسبوع", "weekly", "per week", "a week"),
    "yearly": ("سنوي", "سنويا", "في السنة", "بالسنة", "yearly", "per year", "a year", "annual", "annually"),
}
UNFURNISHED = ("مش مفروشة", "مش مفروش", "غير مفروشة", "غير مفروش", "بدون فرش", "من غير فرش", "فاضية", "فاضي", "unfurnished", "not furnished")
FURNISHED = ("مفروشة", "مفروشه", "مفروش", "furnished")
SUITABLE_WORDS = {
    "female_students": ("طالبات", "طالبة", "بنات", "female students", "girls"),
    "students": ("طالب", "طلاب", "طلبة", "طلبه", "student", "students"),
    "families": ("عيلة", "عيله", "عائلة", "عائله", "عائلي", "عائلية", "اسرة", "اسره", "متجوزين", "family", "families"),
    "singles": ("سنجل", "اعزب", "عزاب", "شباب", "single", "singles", "bachelor"),
}
AMENITY_WORDS = {
    "has_wifi": ("واي فاي", "وايفاي", "انترنت", "wifi", "wi fi", "internet"),
    "has_elevator": ("اسانسير", "أسانسير", "مصعد", "elevator", "lift"),
    "has_garage": ("جراج", "باركنج", "ركنة", "garage", "parking"),
    "has_security": ("حارس", "حراسة", "سيكيوريتي", "security"),
    "has_balcony": ("بلكونة", "بلكونه", "بلكون", "تراس", "balcony", "terrace"),
    "has_air_conditioning": ("تكييف", "تكيف", "مكيف", "مكيفة", "air conditioning", "ac"),
    "near_metro": ("مترو", "metro", "subway"),
    "has_natural_gas": ("غاز طبيعي", "غاز", "natural gas", "gas"),
}
MAX_WORDS = ("تحت", "اقل من", "أقل من", "مش اكتر من", "مش اكثر من", "بحد اقصى", "لحد", "في حدود", "حوالي", "ميزانية", "ميزانيه", "ميزانيتي", "ميزانيتنا", "under", "below", "less than", "max", "maximum", "up to", "budget", "around", "within")
MIN_WORDS = ("فوق", "اكتر من", "اكثر من", "على الاقل", "above", "over", "more than", "at least", "from")
CURRENCY = ("جنيه", "ج", "جم", "egp", "le", "pounds", "pound")
THOUSAND = ("الف", "آلاف", "الاف", "ألف", "k", "thousand")
FILLER = {
    _phrase(x)[0]
    for x in (
        "بدور", "ادور", "بادور", "دور", "عايز", "عاوز", "عايزة", "عاوزة", "عايزين", "محتاج",
        "محتاجة", "محتاجين", "نفسي", "ابحث", "ابغى", "اريد", "على", "علي", "عن", "في", "فى",
        "من", "الى", "الي", "إلى", "و", "او", "أو", "انا", "احنا", "ليا", "لينا", "لي", "مكان",
        "سكن", "ايجار", "للايجار", "إيجار", "اجار", "حاجة", "حاجه", "يكون", "تكون", "فيها",
        "فيه", "بس", "كده", "يا", "ريت", "لو", "سمحت", "ممكن", "استنى", "استني", "لا", "قصدي",
        "اقصد", "مش", "بل", "اسف", "منطقة", "حي", "مدينة", "محافظة", "جنيه", "ج",
        "i", "im", "am", "a", "an", "the", "in", "at", "for", "to", "of", "on", "and", "or",
        "want", "need", "looking", "look", "find", "me", "my", "we", "us", "please", "with",
        "wait", "no", "sorry", "mean", "actually", "rent", "place", "area", "city", "egp",
    )
}

LABELS = {
    "room": ("Room", "غرفة"),
    "bed": ("Bed", "سرير"),
    "monthly": ("Monthly", "شهري"),
    "daily": ("Daily", "يومي"),
    "weekly": ("Weekly", "أسبوعي"),
    "yearly": ("Yearly", "سنوي"),
    "furnished": ("Furnished", "مفروش"),
    "unfurnished": ("Unfurnished", "غير مفروش"),
    "families": ("Families", "عائلات"),
    "singles": ("Singles", "أفراد"),
    "students": ("Students", "طلاب"),
    "female_students": ("Female students", "طالبات"),
    "has_wifi": ("WiFi", "واي فاي"),
    "has_elevator": ("Elevator", "أسانسير"),
    "has_garage": ("Garage", "جراج"),
    "has_security": ("Security", "أمن"),
    "has_balcony": ("Balcony", "بلكونة"),
    "has_air_conditioning": ("Air conditioning", "تكييف"),
    "near_metro": ("Near the metro", "قريب من المترو"),
    "has_natural_gas": ("Natural gas", "غاز طبيعي"),
}


def _label(key, arabic):
    return LABELS[key][1 if arabic else 0]


def _money(value, arabic):
    text = f"{value:,}"
    return f"{text} ج.م" if arabic else f"EGP {text}"


# -- catalog -----------------------------------------------------------------


def _alias_groups():
    groups = {}
    for names in LOCATIONS:
        keys = {_phrase(n) for n in names}
        for key in keys:
            groups.setdefault(key, set()).update(keys)
    return groups


def _place_phrases(item, groups):
    phrases = {
        _phrase(x)
        for x in (item.name, getattr(item, "name_ar", ""), getattr(item, "name_en", ""))
        if x
    }
    for key in list(phrases):
        phrases |= groups.get(key, set())
    return {p for p in phrases if p}


def _places(groups):
    governorates = list(Governorate.objects.filter(is_active=True))
    cities = list(
        City.objects.filter(is_active=True, governorate__is_active=True).select_related(
            "governorate"
        )
    )
    city_ids = {c.pkid for c in cities}
    districts = [
        d
        for d in District.objects.filter(is_active=True).select_related("city")
        if d.city_id in city_ids
    ]
    rank = {"district": 0, "city": 1, "governorate": 2}
    return [
        (phrase, kind, item, rank[kind])
        for kind, items in (
            ("district", districts),
            ("city", cities),
            ("governorate", governorates),
        )
        for item in items
        for phrase in _place_phrases(item, groups)
    ]


# -- parsing -----------------------------------------------------------------


def _location(text, chips, filters, notes, arabic):
    groups = _alias_groups()
    places = _places(groups)
    hits = []
    for phrase, kind, item, rank in places:
        for a, b in text.find(phrase):
            hits.append((a, b, kind, item, rank))
    if not hits:
        return
    # Longest phrase wins where mentions overlap ("Nasr City" over "City").
    hits.sort(key=lambda h: (h[0], -(h[1] - h[0]), h[4]))
    kept = []
    for hit in hits:
        if all(hit[0] >= k[1] or hit[1] <= k[0] or hit[:2] == k[:2] for k in kept):
            kept.append(hit)
    for a, b, *_ in kept:
        text.take(a, b)

    def city_of(hit):
        _, _, kind, item, _ = hit
        return item if kind == "city" else item.city if kind == "district" else None

    def governorate_of(hit):
        _, _, kind, item, _ = hit
        if kind == "governorate":
            return item
        return city_of(hit).governorate

    # A later place corrects an earlier one ("Cairo... wait, Alexandria").
    last_start = max(h[0] for h in kept)
    chosen = min((h for h in kept if h[0] == last_start), key=lambda h: h[4])

    def compatible(hit):
        if chosen[2] == "governorate":
            return governorate_of(hit).pkid == chosen[3].pkid
        if chosen[2] == "city":
            return city_of(hit) is not None and city_of(hit).pkid == chosen[3].pkid
        return hit[2] == "district" and hit[3].pkid == chosen[3].pkid

    narrower = [h for h in kept if compatible(h) and h[4] < chosen[4]]
    if narrower:
        chosen = min(narrower, key=lambda h: (h[4], -h[0]))
    kind, item = chosen[2], chosen[3]
    if kind == "governorate":
        cities = [c for _, k, c, _ in places if k == "city" and c.governorate_id == item.pkid]
        names = _place_phrases(item, groups)
        same = [c for c in cities if _place_phrases(c, groups) & names]
        unique = {c.pkid: c for c in (same or cities)}
        if len(unique) != 1:
            notes.append(
                f"حدد المدينة في {location_label(item, 'ar')}"
                if arabic
                else f"Choose a city in {location_label(item, 'en')}"
            )
            return
        kind, item = "city", next(iter(unique.values()))
    city = item if kind == "city" else item.city
    lang = "ar" if arabic else "en"
    filters["city"] = str(city.id)
    filters["city_name"] = location_label(city, lang)
    chips.append({"id": "city", "label": filters["city_name"]})
    if kind == "district":
        filters["district_ids"] = [str(item.id)]
        chips.append({"id": "district_ids", "label": location_label(item, lang)})


def _numbers(text):
    """Amounts in the text: (start, end, value), with "10 آلاف" and "10k"."""
    found = []
    i = 0
    while i < len(text.raw):
        token = text.raw[i]
        m = re.fullmatch(r"[لب]?(\d+(?:\.\d+)?)(k|الف)?", token)
        if m and text.free(i, i + 1):
            value, end = float(m.group(1)), i + 1
            if m.group(2) or (end < len(text.raw) and text.forms[end] & {normalize(x) for x in THOUSAND}):
                value *= 1000
                end += 0 if m.group(2) else 1
            if end < len(text.raw) and text.forms[end] & {normalize(x) for x in CURRENCY}:
                end += 1
            found.append((i, end, int(value)))
            i = end
            continue
        i += 1
    return found


def _before(text, index, phrases, reach=3):
    for p in phrases:
        phrase = _phrase(p)
        for a, b in text.find(phrase, max(0, index - reach - len(phrase))):
            if b <= index and index - b <= reach - 1:
                return a
    return None


def _bedrooms(text, chips, filters, arabic):
    nouns = {normalize(x) for x in ROOM_NOUNS}
    for i in range(len(text.raw)):
        if not text.free(i, i + 1):
            continue
        if text.forms[i] & {normalize(x) for x in PAIR_ROOMS}:
            count, a, b = 2, i, i + 1
        elif i + 1 < len(text.raw) and text.forms[i + 1] & nouns:
            word = text.raw[i]
            count = int(word) if word.isdigit() else _COUNTS.get(word)
            if not count:
                continue
            a, b = i, i + 2
        else:
            continue
        if not 1 <= count <= 10:
            continue
        # "غرفة نوم" / "bedroom" after the noun belongs to the same phrase.
        if b < len(text.raw) and text.raw[b] in {"نوم", "bed"}:
            b += 1
        text.take(a, b)
        filters["bedrooms"] = str(count)
        chips.append(
            {
                "id": "bedrooms",
                "label": f"{count} غرف نوم" if arabic else f"{count} bedrooms",
            }
        )
        return


def _budget(text, chips, filters, arabic):
    numbers = [n for n in _numbers(text) if n[2] >= 100]
    if not numbers:
        return False
    low = high = None
    joins = {normalize(x) for x in ("ل", "الى", "إلى", "لحد", "و", "to", "and")}
    for (a1, b1, v1), (a2, b2, v2) in zip(numbers, numbers[1:]):
        # "من 5000 ل 8000", "5000 - 8000", "between 5k and 8k".
        if a2 - b1 <= 1 and (a2 == b1 or text.raw[b1] in joins):
            low, high = sorted((v1, v2))
            start = _before(text, a1, ("من", "بين", "from", "between"), 1)
            text.take(a1 if start is None else start, b2)
            break
    else:
        for a, b, value in numbers:
            top, bottom = _before(text, a, MAX_WORDS), _before(text, a, MIN_WORDS)
            if top is not None or (bottom is None and high is None):
                high = value
                text.take(a if top is None else top, b)
            elif bottom is not None:
                low = value
                text.take(bottom, b)
    if low is not None:
        filters["price_min"] = str(low)
        chips.append(
            {"id": "price_min", "label": ("من " if arabic else "From ") + _money(low, arabic)}
        )
    if high is not None:
        filters["price_max"] = str(high)
        chips.append(
            {"id": "price_max", "label": ("حتى " if arabic else "Up to ") + _money(high, arabic)}
        )
    return low is not None or high is not None


def _period(text, chips, filters, arabic, budget):
    for key, words in PERIOD_WORDS.items():
        span = _first(text, words)
        if span:
            text.take(*span)
            filters["price_period"] = key
            chips.append({"id": "price_period", "label": _label(key, arabic)})
            return
    if budget:
        # Egyptian rents are quoted monthly; the chip shows the assumption.
        filters["price_period"] = "monthly"
        chips.append({"id": "price_period", "label": _label("monthly", arabic)})


def _one_of(text, chips, filters, arabic, key, vocabulary, catalog=None, label=None):
    for value, words in vocabulary.items():
        if catalog is not None and value not in catalog:
            continue
        span = _first(text, words)
        if span:
            text.take(*span)
            filters[key] = value
            chips.append({"id": key, "label": label(value) if label else _label(value, arabic)})
            return value
    return None


def _property_type(text, chips, filters, arabic):
    types = {t.slug: t for t in PropertyType.objects.filter(is_active=True)}
    vocabulary = {}
    for slug, item in types.items():
        if slug == "room":
            continue  # A room is how the place is rented, not a building type.
        words = set(TYPE_WORDS.get(slug, ())) | set(PROPERTY_TYPES.get(slug, ()))
        words |= {x for x in (item.name, item.name_ar, item.name_en) if x}
        vocabulary[slug] = tuple(words)
    lang = "ar" if arabic else "en"
    return _one_of(
        text,
        chips,
        filters,
        arabic,
        "property_type",
        vocabulary,
        label=lambda slug: property_type_label(types[slug], lang),
    )


def _furnished(text, chips, filters, arabic):
    for value, words, key in (
        ("false", UNFURNISHED, "unfurnished"),
        ("true", FURNISHED, "furnished"),
    ):
        span = _first(text, words)
        if span:
            text.take(*span)
            filters["is_furnished"] = value
            chips.append({"id": "is_furnished", "label": _label(key, arabic)})
            return


def _amenities(text, chips, filters, arabic):
    chosen = []
    for key, words in AMENITY_WORDS.items():
        span = _first(text, words)
        if span:
            text.take(*span)
            chosen.append(key)
            chips.append({"id": key, "label": _label(key, arabic)})
    if chosen:
        filters["amenities"] = chosen


def _leftover(text, raw_words):
    """Phrases the parser could not turn into a filter, in the user's words."""
    runs, run = [], []
    for i in range(len(raw_words) + 1):
        if i < len(raw_words) and i not in text.used and not text.raw[i].isdigit():
            run.append(i)
            continue
        # Filler words stay inside a phrase but not at its edges.
        while run and text.forms[run[0]] & FILLER:
            run.pop(0)
        while run and text.forms[run[-1]] & FILLER:
            run.pop()
        if run:
            runs.append(" ".join(raw_words[k] for k in run))
        run = []
    return runs


def understand(text, language):
    """Return (filters, chips, leftover words, notes) for one request."""
    arabic = language == "ar"
    reading = _Text.read(text)
    raw_words = [_MARKS.sub("", w) for w in _TOKEN.findall(re.sub(r"(?<=\d)[,٬](?=\d{3}\b)", "", str(text)))]
    if len(raw_words) != len(reading.raw):
        raw_words = reading.raw
    filters, chips, notes = {}, [], []
    _location(reading, chips, filters, notes, arabic)
    _bedrooms(reading, chips, filters, arabic)
    _property_type(reading, chips, filters, arabic)
    _one_of(reading, chips, filters, arabic, "suitable_for", SUITABLE_WORDS)
    _one_of(reading, chips, filters, arabic, "rental_scope", SCOPE_WORDS)
    _furnished(reading, chips, filters, arabic)
    _amenities(reading, chips, filters, arabic)
    budget = _budget(reading, chips, filters, arabic)
    _period(reading, chips, filters, arabic, budget)
    return filters, chips, _leftover(reading, raw_words), notes
