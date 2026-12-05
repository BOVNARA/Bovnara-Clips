"""Write the master record + audit as JSON, CSV and Markdown."""
import csv
import json
from pathlib import Path

from .schema import COLUMNS


def _fmt(v):
    if v is None:
        return ""
    if isinstance(v, float):
        return f"{v:.2f}"
    return str(v)


def md_table(rows, cols):
    lines = ["| " + " | ".join(cols) + " |", "|" + "|".join("---" for _ in cols) + "|"]
    for r in rows:
        lines.append("| " + " | ".join(_fmt(r.get(c)).replace("|", "/") for c in cols) + " |")
    return "\n".join(lines)


def write_all(records, audit, outdir, source_note=""):
    out = Path(outdir)
    out.mkdir(parents=True, exist_ok=True)
    master = {
        "schema_version": 1,
        "source": source_note,
        "columns": COLUMNS,
        "summary": audit["summary"],
        "shifts": records,
        "weekly_totals": audit["weekly"],
        "audit_flags": audit["flags"],
    }
    (out / "master_record.json").write_text(json.dumps(master, indent=2), encoding="utf-8")

    with open(out / "shifts.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=COLUMNS)
        w.writeheader()
        w.writerows(records)

    with open(out / "audit_flags.csv", "w", newline="", encoding="utf-8") as f:
        cols = ["severity", "check", "shift_id", "date", "message", "gbp_at_stake"]
        w = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore")
        w.writeheader()
        w.writerows(audit["flags"])

    s = audit["summary"]
    wk_cols = ["week_start", "worked_shifts", "paid_hours", "scheduled_hours", "hours_variance", "gross_gbp",
               "effective_hourly_gbp", "overtime_hours", "night_hours", "unapproved_gbp", "missing_timesheets", "upcoming_shifts"]
    md = [
        "# JoinedUp Shift & Pay Master Record",
        "",
        f"As of **{s['as_of']}**. Source: {source_note or 'n/a'}",
        "",
        "## Summary",
        "",
        f"- Worked shifts: **{s['worked_shifts']}** ({s['paid_hours']:.2f} paid hours), upcoming: {s['upcoming_shifts']}, "
        f"past shifts with no timesheet: **{s['missing_timesheets']}**",
        f"- Gross earned: **£{s['gross_gbp']:.2f}**; paid £{s['paid_gbp']:.2f}; "
        f"awaiting payment £{s['awaiting_payment_gbp']:.2f}",
        f"- Audit flags: **{s['flags_high']} high**, {s['flags_medium']} medium, {s['flags_info']} info",
        f"- Estimated £ at stake (high and medium flags): **£{s['estimated_gbp_at_stake']:.2f}**",
        "",
        "## Audit flags",
        "",
        md_table(audit["flags"], ["severity", "check", "date", "shift_id", "message", "gbp_at_stake"])
        if audit["flags"] else "_No issues found._",
        "",
        "## Weekly totals",
        "",
        md_table(audit["weekly"], wk_cols),
        "",
        "## Shifts",
        "",
        md_table(records, COLUMNS),
        "",
    ]
    (out / "master_record.md").write_text("\n".join(md), encoding="utf-8")
    return out
