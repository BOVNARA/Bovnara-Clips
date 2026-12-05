"""Pay & shift audit over canonical records."""
from collections import defaultdict
from datetime import date, datetime, timedelta

from .normalize import span_hours, _mins

WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]


def _flag(rec, check, severity, msg, gbp_at_stake=None):
    return {"shift_id": rec["shift_id"], "date": rec["date"], "check": check,
            "severity": severity, "message": msg, "gbp_at_stake": gbp_at_stake}


def expected_rate(rec, cfg):
    rates = cfg.get("rates_gbp", {})
    mult = cfg.get("multipliers", {})
    st = rec["shift_type"]
    if rates.get(st) is not None:
        return float(rates[st])
    if st in mult and rates.get("Day") is not None:
        return round(float(rates["Day"]) * float(mult[st]), 2)
    return None


def night_hours(start, end, window):
    """Hours of [start,end) that fall inside the night window (e.g. 22:00-06:00)."""
    if not start or not end:
        return 0.0
    s, e = _mins(start), _mins(end)
    if e <= s:
        e += 1440
    ws, we = _mins(window[0]), _mins(window[1])
    if we <= ws:
        we += 1440
    total = 0
    for shift in (-1440, 0, 1440):  # window instances on prev/same/next day
        lo, hi = max(s, ws + shift), min(e, we + shift)
        total += max(0, hi - lo)
    return total / 60


def week_start(d, start_day):
    idx = WEEKDAYS.index(start_day)
    return d - timedelta(days=(d.weekday() - idx) % 7)


def run_audit(records, cfg, today=None):
    today = today or date.today()
    sla = cfg.get("approval_sla_days", 7)
    htol = cfg.get("hours_tolerance", 0.25)
    mtol = cfg.get("money_tolerance_gbp", 0.05)
    window = cfg.get("night_window", ["22:00", "06:00"])
    night_thr = cfg.get("night_hours_threshold", 3)
    flags = []

    for r in records:
        d = date.fromisoformat(r["date"]) if r["date"] else None
        age = (today - d).days if d else None

        # 1. Unapproved / missing timesheets
        if d and age is not None and age > sla:
            if r["status"] == "Scheduled":
                flags.append(_flag(r, "missing_timesheet", "high",
                                   f"Shift {age} days ago still shows as Scheduled: no timesheet logged.",
                                   _est_pay(r, cfg)))
            elif r["status"] == "Pending Approval":
                flags.append(_flag(r, "unapproved_timesheet", "high",
                                   f"Timesheet pending approval for {age} days (SLA {sla}).",
                                   r["gross_pay_gbp"] or _est_pay(r, cfg)))

        if r["status"] == "Scheduled":
            continue  # remaining checks need logged data

        # 2. Hour mismatches
        sched = _net(span_hours(r["scheduled_start"], r["scheduled_end"]), r["unpaid_break_mins"])
        actual = _net(span_hours(r["actual_start"], r["actual_end"]), r["unpaid_break_mins"])
        paid = r["total_paid_hours"]
        rate = r["hourly_rate_gbp"] or expected_rate(r, cfg)
        if sched is not None and paid is not None and abs(sched - paid) > htol:
            flags.append(_flag(r, "hours_vs_scheduled", "medium" if paid < sched else "info",
                               f"Paid {paid:.2f}h vs scheduled {sched:.2f}h (diff {paid - sched:+.2f}h).",
                               round((sched - paid) * rate, 2) if rate and paid < sched else None))
        if actual is not None and paid is not None and actual - paid > htol:
            flags.append(_flag(r, "hours_vs_logged", "high",
                               f"Logged {actual:.2f}h (clock times) but only {paid:.2f}h paid/approved.",
                               round((actual - paid) * rate, 2) if rate else None))
        if paid is None:
            flags.append(_flag(r, "missing_hours", "medium", "No paid hours recorded for a worked shift."))

        # Break compliance (WTR: 20-min rest break when working > 6h)
        worked = span_hours(r["actual_start"] or r["scheduled_start"], r["actual_end"] or r["scheduled_end"])
        if worked and worked > 6 and (r["unpaid_break_mins"] or 0) < 20:
            flags.append(_flag(r, "break_check", "info",
                               f"{worked:.1f}h shift with {r['unpaid_break_mins'] or 0} min recorded break. "
                               "If you took a break, check it is recorded; if you didn't, you were owed one."))

        # 3. Rate discrepancies
        exp = expected_rate(r, cfg)
        if r["hourly_rate_gbp"] is None:
            flags.append(_flag(r, "missing_rate", "medium", "No hourly rate shown."))
        elif exp is not None and r["hourly_rate_gbp"] + mtol < exp:
            flags.append(_flag(r, "rate_below_expected", "high",
                               f"{r['shift_type']} rate £{r['hourly_rate_gbp']:.2f} < expected £{exp:.2f}.",
                               round((exp - r["hourly_rate_gbp"]) * (paid or 0), 2)))
        nh = night_hours(r["actual_start"] or r["scheduled_start"], r["actual_end"] or r["scheduled_end"], window)
        if r["shift_type"] not in ("Night", "Bank Holiday", "Overtime") and nh >= night_thr:
            n_exp = expected_rate({**r, "shift_type": "Night"}, cfg)
            flags.append(_flag(r, "night_rate_not_applied", "high",
                               f"{nh:.1f}h fall in night window {window[0]}-{window[1]} but shift typed "
                               f"'{r['shift_type']}'.",
                               round((n_exp - r["hourly_rate_gbp"]) * (paid or 0), 2)
                               if n_exp and r["hourly_rate_gbp"] and n_exp > r["hourly_rate_gbp"] else None))
        if r["date"] in cfg.get("bank_holidays", []) and r["shift_type"] != "Bank Holiday":
            flags.append(_flag(r, "bank_holiday_rate_not_applied", "high",
                               f"{r['date']} is a bank holiday but shift typed '{r['shift_type']}'."))
        if paid is not None and r["hourly_rate_gbp"] and r["gross_pay_gbp"] is not None:
            calc = round(paid * r["hourly_rate_gbp"], 2)
            if abs(calc - r["gross_pay_gbp"]) > mtol:
                flags.append(_flag(r, "gross_mismatch", "high" if r["gross_pay_gbp"] < calc else "info",
                                   f"Gross £{r['gross_pay_gbp']:.2f} != {paid}h x £{r['hourly_rate_gbp']:.2f} "
                                   f"= £{calc:.2f}.",
                                   round(calc - r["gross_pay_gbp"], 2) if r["gross_pay_gbp"] < calc else None))

    flags += _cross_shift_checks(records, cfg)
    weekly = weekly_totals(records, cfg, today)
    for w in weekly:
        thr = cfg.get("weekly_overtime_threshold_hours")
        if thr and w["paid_hours"] > thr and w["overtime_hours"] == 0:
            flags.append({"shift_id": None, "date": w["week_start"], "check": "weekly_overtime_not_applied",
                          "severity": "medium", "gbp_at_stake": None,
                          "message": f"Week of {w['week_start']}: {w['paid_hours']:.2f}h paid exceeds "
                                     f"{thr}h threshold but no Overtime-typed shifts."})
        if w["paid_hours"] > 48:
            flags.append({"shift_id": None, "date": w["week_start"], "check": "wtr_48h", "severity": "info",
                          "gbp_at_stake": None,
                          "message": f"Week of {w['week_start']}: {w['paid_hours']:.2f}h. The 48h limit is a "
                                     "17-week average and you can opt out, but keep an eye on it for fatigue."})
    sev = {"high": 0, "medium": 1, "info": 2}
    flags.sort(key=lambda f: (sev[f["severity"]], f["date"] or ""))
    return {"flags": flags, "weekly": weekly, "summary": summary(records, flags, weekly, today)}


def _net(span, brk):
    return None if span is None else round(span - (brk or 0) / 60, 2)


def _est_pay(r, cfg):
    hrs = r["total_paid_hours"] or _net(span_hours(r["scheduled_start"], r["scheduled_end"]), r["unpaid_break_mins"])
    rate = r["hourly_rate_gbp"] or expected_rate(r, cfg)
    return round(hrs * rate, 2) if hrs and rate else None


def _abs_interval(r):
    s = r["actual_start"] or r["scheduled_start"]
    e = r["actual_end"] or r["scheduled_end"]
    if not (r["date"] and s and e):
        return None
    d = date.fromisoformat(r["date"])
    start = datetime.combine(d, datetime.strptime(s, "%H:%M").time())
    end = datetime.combine(d, datetime.strptime(e, "%H:%M").time())
    if end <= start:
        end += timedelta(days=1)
    return start, end


def _cross_shift_checks(records, cfg):
    flags = []
    iv = sorted(((r, _abs_interval(r)) for r in records if _abs_interval(r)), key=lambda x: x[1][0])
    for (a, (as_, ae)), (b, (bs, be)) in zip(iv, iv[1:]):
        if bs < ae:
            flags.append(_flag(b, "overlap_or_duplicate", "medium",
                               f"Overlaps shift {a['shift_id']} on {a['date']}: possible duplicate booking."))
        elif (bs - ae) < timedelta(hours=11):
            flags.append(_flag(b, "short_rest", "info",
                               f"Only {(bs - ae).total_seconds() / 3600:.1f}h rest since previous shift "
                               "(WTR daily rest is 11h)."))
    return flags


def weekly_totals(records, cfg, today=None):
    today = today or date.today()
    start_day = cfg.get("pay_week_start", "Monday")
    weeks = defaultdict(lambda: {"shifts": 0, "paid_hours": 0.0, "scheduled_hours": 0.0, "gross_gbp": 0.0,
                                 "overtime_hours": 0.0, "night_hours": 0.0, "by_status": defaultdict(int),
                                 "unapproved_gbp": 0.0, "upcoming_shifts": 0, "upcoming_hours": 0.0,
                                 "missing_timesheets": 0})
    for r in records:
        if not r["date"]:
            continue
        ws = week_start(date.fromisoformat(r["date"]), start_day).isoformat()
        w = weeks[ws]
        w["by_status"][r["status"]] += 1
        sched = _net(span_hours(r["scheduled_start"], r["scheduled_end"]), r["unpaid_break_mins"]) or 0
        w["scheduled_hours"] += sched
        if r["status"] == "Scheduled":
            if date.fromisoformat(r["date"]) >= today:
                w["upcoming_shifts"] += 1
                w["upcoming_hours"] += sched
            else:
                w["missing_timesheets"] += 1  # past shift, never logged: counts against variance
            continue
        w["shifts"] += 1
        hrs = r["total_paid_hours"] or 0
        w["paid_hours"] += hrs
        w["gross_gbp"] += r["gross_pay_gbp"] or 0
        if r["shift_type"] == "Overtime":
            w["overtime_hours"] += hrs
        if r["shift_type"] == "Night":
            w["night_hours"] += hrs
        if r["status"] == "Pending Approval":
            w["unapproved_gbp"] += r["gross_pay_gbp"] or _est_pay(r, cfg) or 0
    out = []
    for ws in sorted(weeks):
        w = weeks[ws]
        out.append({
            "week_start": ws,
            "worked_shifts": w["shifts"],
            "paid_hours": round(w["paid_hours"], 2),
            "scheduled_hours": round(w["scheduled_hours"], 2),
            "hours_variance": round(w["paid_hours"] - (w["scheduled_hours"] - w["upcoming_hours"]), 2),
            "gross_gbp": round(w["gross_gbp"], 2),
            "effective_hourly_gbp": round(w["gross_gbp"] / w["paid_hours"], 2) if w["paid_hours"] else None,
            "overtime_hours": round(w["overtime_hours"], 2),
            "night_hours": round(w["night_hours"], 2),
            "unapproved_gbp": round(w["unapproved_gbp"], 2),
            "missing_timesheets": w["missing_timesheets"],
            "upcoming_shifts": w["upcoming_shifts"],
            "upcoming_hours": round(w["upcoming_hours"], 2),
            "by_status": dict(w["by_status"]),
        })
    return out


def summary(records, flags, weekly, today):
    worked = [r for r in records if r["status"] != "Scheduled"]
    at_stake = sum(f["gbp_at_stake"] or 0 for f in flags if f["severity"] in ("high", "medium"))
    return {
        "as_of": today.isoformat(),
        "total_records": len(records),
        "worked_shifts": len(worked),
        "upcoming_shifts": sum(r["status"] == "Scheduled" and (r["date"] or "") >= today.isoformat() for r in records),
        "missing_timesheets": sum(r["status"] == "Scheduled" and (r["date"] or "9999") < today.isoformat()
                                  for r in records),
        "paid_hours": round(sum(r["total_paid_hours"] or 0 for r in worked), 2),
        "gross_gbp": round(sum(r["gross_pay_gbp"] or 0 for r in worked), 2),
        "paid_gbp": round(sum(r["gross_pay_gbp"] or 0 for r in worked if r["status"] == "Paid"), 2),
        "awaiting_payment_gbp": round(sum(r["gross_pay_gbp"] or 0 for r in worked
                                          if r["status"] in ("Approved", "Pending Approval")), 2),
        "flags_high": sum(f["severity"] == "high" for f in flags),
        "flags_medium": sum(f["severity"] == "medium" for f in flags),
        "flags_info": sum(f["severity"] == "info" for f in flags),
        "estimated_gbp_at_stake": round(at_stake, 2),
        "weeks_covered": len(weekly),
    }
