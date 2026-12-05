"""Usage: python -m jup.cli INPUT [INPUT ...] [--config config/rates.json] [--out output] [--today YYYY-MM-DD]

INPUT may be a JoinedUp API JSON capture, a CSV export / manual sheet, or Firecrawl markdown (.md/.txt).
"""
import argparse
import json
from datetime import date
from pathlib import Path

from .audit import run_audit
from .export import write_all
from .normalize import load_any, merge


def main(argv=None):
    p = argparse.ArgumentParser(description="Normalize + audit JoinedUp shift/pay data.")
    p.add_argument("inputs", nargs="+")
    p.add_argument("--config", default=None)
    p.add_argument("--out", default="output")
    p.add_argument("--today", default=None, help="override 'today' (YYYY-MM-DD) for the ageing checks")
    a = p.parse_args(argv)

    here = Path(__file__).resolve().parent.parent
    cfg_path = Path(a.config) if a.config else (here / "config/rates.json" if (here / "config/rates.json").exists()
                                                 else here / "config/rates.example.json")
    cfg = json.loads(cfg_path.read_text(encoding="utf-8"))
    bh = tuple(cfg.get("bank_holidays", []))
    today = date.fromisoformat(a.today) if a.today else date.today()

    records = []
    for path in a.inputs:
        got = load_any(path, bh, default_year=today.year)
        print(f"  {path}: {len(got)} shift(s) parsed")
        records += got
    records = merge(records)
    audit = run_audit(records, cfg, today)
    out = write_all(records, audit, a.out, source_note=", ".join(Path(x).name for x in a.inputs))
    s = audit["summary"]
    print(f"\n{s['total_records']} shifts | {s['paid_hours']}h | gross £{s['gross_gbp']:.2f} | "
          f"flags: {s['flags_high']} high / {s['flags_medium']} med / {s['flags_info']} info | "
          f"~£{s['estimated_gbp_at_stake']:.2f} at stake")
    print(f"Wrote {out}/master_record.json, master_record.md, shifts.csv, audit_flags.csv  (config: {cfg_path.name})")


if __name__ == "__main__":
    main()
