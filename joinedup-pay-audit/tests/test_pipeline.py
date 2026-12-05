import json
import unittest
from datetime import date
from pathlib import Path

from jup.audit import run_audit, night_hours
from jup.normalize import load_any, merge
from jup.schema import COLUMNS

ROOT = Path(__file__).resolve().parent.parent
CFG = json.loads((ROOT / "config/rates.sample.json").read_text())
BH = tuple(CFG["bank_holidays"])
TODAY = date(2026, 12, 5)


def load():
    recs = load_any(ROOT / "samples/sample_api_capture.json", BH) + load_any(ROOT / "samples/sample_portal.md", BH, 2026)
    return merge(recs)


class Pipeline(unittest.TestCase):
    def setUp(self):
        self.recs = load()
        self.by_id = {r["shift_id"]: r for r in self.recs}
        self.audit = run_audit(self.recs, CFG, TODAY)
        self.checks = {(f["shift_id"], f["check"]) for f in self.audit["flags"]}

    def test_schema_and_count(self):
        self.assertEqual(len(self.recs), 11)
        for r in self.recs:
            self.assertEqual(list(r), COLUMNS)

    def test_normalisation(self):
        r = self.by_id["S1001"]
        # 06:00Z in November = 06:00 UK (GMT)
        self.assertEqual((r["date"], r["day_of_week"], r["scheduled_start"]), ("2026-11-02", "Monday", "06:00"))
        self.assertEqual(r["depot_or_location"], "Example Mail Centre")
        self.assertEqual(r["status"], "Paid")
        self.assertEqual(self.by_id["S1006"]["status"], "Pending Approval")
        self.assertEqual(self.by_id["S1006"]["total_paid_hours"], 7.5)  # derived
        self.assertEqual(self.by_id["S1007"]["status"], "Scheduled")
        self.assertEqual(self.by_id["S1009"]["shift_type"], "Bank Holiday")

    def test_markdown_parse(self):
        r = self.by_id["S1010"]
        self.assertEqual((r["scheduled_start"], r["scheduled_end"], r["unpaid_break_mins"]), ("21:00", "05:00", 30))
        self.assertEqual((r["hourly_rate_gbp"], r["gross_pay_gbp"], r["status"], r["shift_type"]),
                         (14.0, 105.0, "Approved", "Night"))

    def test_1_unapproved_and_missing(self):
        self.assertIn(("S1006", "unapproved_timesheet"), self.checks)
        self.assertIn(("S1007", "missing_timesheet"), self.checks)
        self.assertNotIn(("S1008", "missing_timesheet"), self.checks)  # future shift

    def test_2_hour_mismatch(self):
        self.assertIn(("S1002", "hours_vs_logged"), self.checks)  # clocked out 1h late, not paid

    def test_3_rates(self):
        self.assertIn(("S1003", "night_rate_not_applied"), self.checks)
        self.assertIn(("S1005", "gross_mismatch"), self.checks)
        self.assertIn(("S1011", "rate_below_expected"), self.checks)
        self.assertNotIn(("S1004", "night_rate_not_applied"), self.checks)

    def test_4_weekly(self):
        w = {x["week_start"]: x for x in self.audit["weekly"]}
        self.assertEqual(w["2026-11-02"]["paid_hours"], 30.0)
        self.assertEqual(w["2026-11-02"]["gross_gbp"], 397.5)
        # S1007 (past, never logged) must show as a shortfall, not as "upcoming"
        self.assertEqual(w["2026-11-16"]["missing_timesheets"], 1)
        self.assertEqual(w["2026-11-16"]["upcoming_shifts"], 0)
        self.assertEqual(w["2026-11-16"]["hours_variance"], -7.5)
        self.assertEqual(w["2026-12-07"]["upcoming_shifts"], 1)

    def test_har_ignores_headers(self):
        import tempfile
        body = (ROOT / "samples/sample_api_capture.json").read_text()
        har = {"log": {"entries": [
            {"request": {"headers": [{"name": "Authorization", "value": "Bearer SECRET"}]},
             "response": {"content": {"mimeType": "application/json", "text": body}}},
            {"request": {}, "response": {"content": {"mimeType": "application/json", "text": '{"user": {"name": "x"}}'}}},
        ]}}
        with tempfile.NamedTemporaryFile("w", suffix=".har", delete=False) as f:
            json.dump(har, f)
        recs = load_any(f.name, BH)
        Path(f.name).unlink()
        self.assertEqual(len(recs), 9)
        self.assertNotIn("SECRET", json.dumps(recs))

    def test_night_hours(self):
        self.assertEqual(night_hours("22:00", "06:00", ["22:00", "06:00"]), 8.0)
        self.assertEqual(night_hours("21:00", "05:00", ["22:00", "06:00"]), 7.0)
        self.assertEqual(night_hours("06:00", "14:00", ["22:00", "06:00"]), 0.0)


if __name__ == "__main__":
    unittest.main()
