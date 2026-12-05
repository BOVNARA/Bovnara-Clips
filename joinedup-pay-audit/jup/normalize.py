"""Turn raw JoinedUp data (API JSON capture, CSV, or Firecrawl markdown) into canonical records."""
import csv
import hashlib
import json
import re
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from .schema import COLUMNS, STATUS_ALIASES, empty_record

UK = ZoneInfo("Europe/London")

# Candidate raw keys for each canonical field (case/punctuation-insensitive match).
FIELD_ALIASES = {
    "shift_id": ["shift_id", "shiftid", "id", "bookingid", "booking_id", "jobid", "timesheetid", "reference", "ref"],
    "date": ["date", "shiftdate", "workdate", "day"],
    "depot_or_location": ["depot_or_location", "depot", "location", "site", "sitename", "branch", "address", "client", "clientname"],
    "shift_type": ["shift_type", "shifttype", "type", "category", "ratetype", "role"],
    "scheduled_start": ["scheduled_start", "scheduledstart", "start", "starttime", "plannedstart", "bookedstart", "startdatetime", "startat"],
    "scheduled_end": ["scheduled_end", "scheduledend", "end", "endtime", "plannedend", "bookedend", "enddatetime", "endat", "finish"],
    "actual_start": ["actual_start", "actualstart", "clockin", "clockedin", "signin", "timesheetstart", "loggedstart"],
    "actual_end": ["actual_end", "actualend", "clockout", "clockedout", "signout", "timesheetend", "loggedend"],
    "unpaid_break_mins": ["unpaid_break_mins", "break", "breakmins", "breakminutes", "breakduration", "unpaidbreak"],
    "total_paid_hours": ["total_paid_hours", "paidhours", "hours", "totalhours", "approvedhours", "units", "quantity"],
    "hourly_rate_gbp": ["hourly_rate_gbp", "rate", "hourlyrate", "payrate", "rateperhour"],
    "gross_pay_gbp": ["gross_pay_gbp", "gross", "grosspay", "pay", "amount", "total", "totalpay", "value"],
    "status": ["status", "state", "timesheetstatus", "approvalstatus"],
    "notes": ["notes", "note", "comment", "comments", "description"],
}

TIME_RE = re.compile(r"\b([01]?\d|2[0-3])[:.]([0-5]\d)\b")


def _key(s):
    return re.sub(r"[^a-z0-9]", "", str(s).lower())


def _flatten(obj, prefix=""):
    """Flatten nested dicts so e.g. {'site': {'name': 'X'}} exposes 'sitename'."""
    out = {}
    for k, v in obj.items():
        kk = _key(prefix + str(k))
        if isinstance(v, dict):
            out.update(_flatten(v, prefix + str(k)))
            # also expose the leaf under the bare parent key if it has a name/value
            for leaf in ("name", "value", "label"):
                if leaf in v and kk not in out:
                    out[kk] = v[leaf]
        else:
            out[kk] = v
    return out


def _pick(flat, field):
    for alias in FIELD_ALIASES[field]:
        a = _key(alias)
        if a in flat and flat[a] not in (None, ""):
            return flat[a]
    return None


def parse_money(v):
    if v is None or v == "":
        return None
    if isinstance(v, (int, float)):
        return round(float(v), 2)
    m = re.search(r"-?\d[\d,]*\.?\d*", str(v))
    return round(float(m.group(0).replace(",", "")), 2) if m else None


def parse_number(v):
    return parse_money(v)


def parse_datetime_like(v):
    """Return (date|None, 'HH:MM'|None) from ISO datetimes, 'HH:MM', epoch ms, etc."""
    if v is None or v == "":
        return None, None
    if isinstance(v, (int, float)) and v > 10_000_000_000:  # epoch ms
        dt = datetime.fromtimestamp(v / 1000, tz=UK)
        return dt.date(), dt.strftime("%H:%M")
    s = str(v).strip()
    try:
        dt = datetime.fromisoformat(s.replace("Z", "+00:00"))
        if dt.tzinfo is not None:
            dt = dt.astimezone(UK)
        has_time = "T" in s or " " in s
        return dt.date(), (dt.strftime("%H:%M") if has_time else None)
    except ValueError:
        pass
    d = parse_date(s)
    m = TIME_RE.search(s)
    return d, (f"{int(m.group(1)):02d}:{m.group(2)}" if m else None)


DATE_FORMATS = ["%Y-%m-%d", "%d/%m/%Y", "%d/%m/%y", "%d-%m-%Y", "%d %b %Y", "%d %B %Y",
                "%a %d %b %Y", "%A %d %B %Y", "%a, %d %b %Y", "%A, %d %B %Y", "%d %b", "%a %d %b"]


def parse_date(s, default_year=None):
    if s is None:
        return None
    if isinstance(s, date):
        return s
    s = re.sub(r"(\d)(st|nd|rd|th)\b", r"\1", str(s).strip())
    for cand in [s] + re.findall(r"\d{4}-\d{2}-\d{2}|\d{1,2}/\d{1,2}/\d{2,4}|(?:[A-Za-z]{3,9},? )?\d{1,2} [A-Za-z]{3,9}(?: \d{4})?", s):
        for fmt in DATE_FORMATS:
            try:
                if "%Y" in fmt or "%y" in fmt:
                    return datetime.strptime(cand.strip(), fmt).date()
                year = default_year or date.today().year
                return datetime.strptime(f"{cand.strip()} {year}", fmt + " %Y").date()
            except ValueError:
                continue
    return None


def normalize_status(v):
    if v is None:
        return None
    s = str(v).strip().lower().replace("_", " ")
    if s in STATUS_ALIASES:
        return STATUS_ALIASES[s]
    for alias, canon in sorted(STATUS_ALIASES.items(), key=lambda x: -len(x[0])):
        if alias in s:
            return canon
    return str(v).strip().title()


def normalize_shift_type(v, start=None, end=None, d=None, bank_holidays=()):
    s = str(v or "").lower()
    if "bank" in s or (d and d.isoformat() in bank_holidays):
        return "Bank Holiday"
    if "over" in s or s in ("ot",):
        return "Overtime"
    if "night" in s:
        return "Night"
    if "weekend" in s or "sat" in s or "sun" in s:
        return "Weekend"
    if "day" in s:
        return "Day"
    # infer from times: starts 18:00-03:59 or crosses midnight -> Night
    if start:
        h = int(start[:2])
        if h >= 18 or h < 4 or (end and end < start):
            return "Night"
        return "Day"
    return None


def _mins(hhmm):
    return int(hhmm[:2]) * 60 + int(hhmm[3:5])


def span_hours(start, end):
    if not start or not end:
        return None
    m = _mins(end) - _mins(start)
    if m <= 0:
        m += 24 * 60  # crosses midnight
    return m / 60


def finalize(rec, bank_holidays=()):
    """Fill derived fields and make the record consistent."""
    d = rec["date"]
    if isinstance(d, date):
        rec["date"] = d.isoformat()
    if rec["date"]:
        rec["day_of_week"] = date.fromisoformat(rec["date"]).strftime("%A")
    rec["status"] = normalize_status(rec["status"]) or ("Scheduled" if not rec["actual_start"] else None)
    rec["shift_type"] = normalize_shift_type(
        rec["shift_type"], rec["scheduled_start"] or rec["actual_start"],
        rec["scheduled_end"] or rec["actual_end"],
        date.fromisoformat(rec["date"]) if rec["date"] else None, bank_holidays)
    if rec["unpaid_break_mins"] is not None:
        rec["unpaid_break_mins"] = int(round(parse_number(rec["unpaid_break_mins"]) or 0))
    for f in ("total_paid_hours",):
        rec[f] = parse_number(rec[f])
    for f in ("hourly_rate_gbp", "gross_pay_gbp"):
        rec[f] = parse_money(rec[f])
    if rec["total_paid_hours"] is None:
        span = span_hours(rec["actual_start"], rec["actual_end"])
        if span is None and rec["status"] == "Scheduled":
            span = span_hours(rec["scheduled_start"], rec["scheduled_end"])
        if span is not None:
            rec["total_paid_hours"] = round(span - (rec["unpaid_break_mins"] or 0) / 60, 2)
            rec["notes"] = _append(rec["notes"], "paid hours derived from times")
    if rec["gross_pay_gbp"] is None and rec["total_paid_hours"] is not None and rec["hourly_rate_gbp"] is not None \
            and rec["status"] != "Scheduled":
        rec["gross_pay_gbp"] = round(rec["total_paid_hours"] * rec["hourly_rate_gbp"], 2)
        rec["notes"] = _append(rec["notes"], "gross derived = hours x rate")
    if not rec["shift_id"]:
        basis = f"{rec['date']}|{rec['scheduled_start'] or rec['actual_start']}|{rec['depot_or_location']}"
        rec["shift_id"] = "gen-" + hashlib.sha1(basis.encode()).hexdigest()[:10]
    rec["shift_id"] = str(rec["shift_id"])
    return {c: rec.get(c) for c in COLUMNS}


def _append(notes, msg):
    return f"{notes}; {msg}" if notes else msg


def from_dict(raw, bank_holidays=()):
    flat = _flatten(raw)
    rec = empty_record()
    for field in ("shift_id", "depot_or_location", "shift_type", "unpaid_break_mins",
                  "total_paid_hours", "hourly_rate_gbp", "gross_pay_gbp", "status", "notes"):
        rec[field] = _pick(flat, field)
    d_raw = _pick(flat, "date")
    d = parse_date(d_raw) if d_raw is not None else None
    for field in ("scheduled_start", "scheduled_end", "actual_start", "actual_end"):
        fd, ft = parse_datetime_like(_pick(flat, field))
        rec[field] = ft
        if d is None and field in ("scheduled_start", "actual_start") and fd:
            d = fd
    rec["date"] = d
    if isinstance(rec["unpaid_break_mins"], str) and ":" in rec["unpaid_break_mins"]:
        h, m = rec["unpaid_break_mins"].split(":")[:2]
        rec["unpaid_break_mins"] = int(h) * 60 + int(m)
    return finalize(rec, bank_holidays)


def _find_record_list(obj):
    """Find the list of shift-like dicts inside an arbitrary API response."""
    if isinstance(obj, list) and obj and all(isinstance(x, dict) for x in obj):
        return obj
    if isinstance(obj, dict):
        for k in ("shifts", "timesheets", "bookings", "data", "items", "results", "records", "jobs"):
            if k in obj:
                found = _find_record_list(obj[k])
                if found:
                    return found
        for v in obj.values():
            found = _find_record_list(v)
            if found:
                return found
    return []


def load_json(path, bank_holidays=()):
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    return [from_dict(r, bank_holidays) for r in _find_record_list(data)]


def load_csv(path, bank_holidays=()):
    with open(path, newline="", encoding="utf-8-sig") as f:
        return [from_dict(r, bank_holidays) for r in csv.DictReader(f)]


# ---------- Firecrawl markdown (heuristic; calibrate against a real capture) ----------
STATUS_WORDS = re.compile(r"\b(" + "|".join(sorted((re.escape(k) for k in STATUS_ALIASES), key=len, reverse=True)) + r")\b", re.I)
RANGE_RE = re.compile(r"([01]?\d|2[0-3])[:.]([0-5]\d)\s*(?:-|–|—|to)\s*([01]?\d|2[0-3])[:.]([0-5]\d)")
BREAK_RE = re.compile(r"(\d{1,3})\s*(?:min|mins|minutes|m)\b[^\n]*break|break[^\n\d]*(\d{1,3})\s*(?:min|mins|minutes|m)?\b", re.I)
RATE_RE = re.compile(r"£\s?(\d+(?:\.\d{1,2})?)\s*(?:/|per)\s*(?:hr|hour|h)\b", re.I)
MONEY_RE = re.compile(r"£\s?(\d[\d,]*(?:\.\d{1,2})?)")
HOURS_RE = re.compile(r"(\d+(?:\.\d+)?)\s*(?:hrs|hours|h)\b(?!\w)", re.I)


def load_markdown(path, bank_holidays=(), default_year=None):
    with open(path, encoding="utf-8") as f:
        text = f.read()
    blocks = re.split(r"\n\s*(?:-{3,}|\*{3,}|_{3,})\s*\n|\n{2,}(?=\S*\s*(?:#|\*\*)?\s*(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun|\d{1,2}[/ ]))", text)
    records = []
    for b in blocks:
        rng = RANGE_RE.search(b)
        d = parse_date(b, default_year)
        if not (rng and d):
            continue
        rec = empty_record()
        rec["date"] = d
        rec["scheduled_start"] = f"{int(rng.group(1)):02d}:{rng.group(2)}"
        rec["scheduled_end"] = f"{int(rng.group(3)):02d}:{rng.group(4)}"
        rngs = RANGE_RE.findall(b)
        if len(rngs) > 1:  # second range on the card = actual/logged times
            a = rngs[1]
            rec["actual_start"], rec["actual_end"] = f"{int(a[0]):02d}:{a[1]}", f"{int(a[2]):02d}:{a[3]}"
        if (m := BREAK_RE.search(b)):
            rec["unpaid_break_mins"] = int(m.group(1) or m.group(2))
        if (m := RATE_RE.search(b)):
            rec["hourly_rate_gbp"] = float(m.group(1))
        monies = [float(x.replace(",", "")) for x in MONEY_RE.findall(b)]
        monies = [x for x in monies if x != rec["hourly_rate_gbp"]]
        if monies:
            rec["gross_pay_gbp"] = max(monies)
        if (m := HOURS_RE.search(b)):
            rec["total_paid_hours"] = float(m.group(1))
        if (m := STATUS_WORDS.search(b)):
            rec["status"] = m.group(1)
        for kw in ("Bank Holiday", "Overtime", "Night", "Weekend", "Day"):
            if re.search(rf"\b{kw}\b", b, re.I):
                rec["shift_type"] = kw
                break
        loc = re.search(r"(?im)^.*\b(?:depot|delivery office|mail centre|DO|MC|hub|site)\b.*$", b)
        if loc:
            rec["depot_or_location"] = re.sub(r"[#*_>\-]+", "", loc.group(0)).strip()
        if (m := re.search(r"(?i)(?:ref|id|booking)\s*[:#]?\s*([A-Z0-9-]{4,})", b)):
            rec["shift_id"] = m.group(1)
        rec["notes"] = "parsed from portal markdown"
        records.append(finalize(rec, bank_holidays))
    return records


def load_har(path, bank_holidays=()):
    """Read a browser 'Save all as HAR' capture. Only JSON response BODIES are used;
    request headers/cookies in the HAR are never read or written anywhere."""
    import base64
    with open(path, encoding="utf-8") as f:
        har = json.load(f)
    out = []
    for e in har.get("log", {}).get("entries", []):
        content = e.get("response", {}).get("content", {})
        if "json" not in (content.get("mimeType") or "") or not content.get("text"):
            continue
        text = content["text"]
        if content.get("encoding") == "base64":
            text = base64.b64decode(text).decode("utf-8", "replace")
        try:
            body = json.loads(text)
        except ValueError:
            continue
        rows = _find_record_list(body)
        # keep only lists that look like shifts (have some time-ish field)
        if rows and any(_pick(_flatten(rows[0]), f) for f in ("scheduled_start", "actual_start", "date")):
            out += [from_dict(r, bank_holidays) for r in rows]
    return out


def load_any(path, bank_holidays=(), default_year=None):
    p = str(path).lower()
    if p.endswith(".har"):
        return load_har(path, bank_holidays)
    if p.endswith(".json"):
        return load_json(path, bank_holidays)
    if p.endswith(".csv"):
        return load_csv(path, bank_holidays)
    return load_markdown(path, bank_holidays, default_year)


def merge(records):
    """De-duplicate by shift_id; later sources fill gaps and advance status."""
    order = {"Scheduled": 0, "Pending Approval": 1, "Approved": 2, "Paid": 3}
    out = {}
    for r in records:
        cur = out.get(r["shift_id"])
        if cur is None:
            out[r["shift_id"]] = dict(r)
            continue
        for k, v in r.items():
            if k == "status":
                if order.get(v, -1) > order.get(cur[k], -1):
                    cur[k] = v
            elif v not in (None, "") and cur.get(k) in (None, ""):
                cur[k] = v
    return sorted(out.values(), key=lambda r: (r["date"] or "", r["scheduled_start"] or r["actual_start"] or ""))
