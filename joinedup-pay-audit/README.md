# JoinedUp shift & pay audit

Turns raw JoinedUp driver-portal data into one clean master record (JSON, CSV and Markdown) and audits it for pay problems. It uses only the Python 3.9+ standard library, with nothing to install.

> **Privacy:** real data goes in `data/`, results go to `output/`, and your rate card goes in `config/rates.json`. All three are git-ignored, along with `*.har` files. Never commit them.

## 1. Get your data out of JoinedUp

`app.joinedup.com/mobile/drivers#/` is a login-walled single-page app. An anonymous scrape just lands on the login page (checked on 2026-12-05). Pick one of these routes:

| Route | Reliability | Security | Effort |
|---|---|---|---|
| **A. HAR capture (recommended)** | Best, because you get the app's own JSON | The HAR file contains your session token. Keep it local and delete it afterwards. | 3 minutes |
| B. Firecrawl with a saved browser profile | Good once set up | Your logged-in JoinedUp session is stored at Firecrawl | Medium |
| C. Export or manual CSV / screenshots | Fine for spot checks | Safest | Manual |

**A. HAR capture (desktop Chrome or Edge)**
1. Log in at `app.joinedup.com` and open DevTools (F12), then the **Network** tab. Tick **Preserve log**.
2. Open your Shifts, Timesheets and Pay screens. Scroll through or page back as far as you want history.
3. Right-click inside the request list and choose **Save all as HAR with content**. Save it to `joinedup-pay-audit/data/`.
4. Run the tool on it (see below), then **delete the .har file**. The loader reads only JSON response bodies and never touches headers or cookies.

**B. Firecrawl.** The Firecrawl tool can't take a raw cookie or auth header. It can only load a saved **browser profile** by name. If you create a Firecrawl profile that is logged in to JoinedUp, a scrape of each view (Shifts, Timesheets, Pay) with a wait of about 4 seconds gives markdown that `jup` can parse. The markdown parser is heuristic, so it needs calibrating against one real capture.

**C.** Any CSV whose column names roughly match the schema below works. Aliases such as `start`, `clock_in`, `rate`, `gross` and `site` are recognised.

## 2. Configure your rate card

```bash
cp config/rates.example.json config/rates.json   # then fill in your rates
```
Take the rates from your agency assignment details or Key Information Document. You set Day, Night, Weekend, Overtime and Bank Holiday rates (or multipliers), plus the night window, the weekly overtime threshold, the pay-week start day and the approval deadline (default 7 days). Bank holidays for England and Wales from 2025 to 2027 are included. Any rate left as `null` is simply not checked.

## 3. Run

```bash
cd joinedup-pay-audit
python3 -m jup.cli data/*.har data/*.csv --out output
python3 -m unittest tests/test_pipeline.py      # 9 tests using synthetic data
```
Inputs can be `.har`, `.json` (a saved API response), `.csv`, or `.md`/`.txt` (Firecrawl markdown). Several inputs are merged and de-duplicated on `shift_id`, and the most advanced status wins.

The tool writes four files to `output/`:
- `master_record.json`: summary, shifts, weekly totals and audit flags. This is the reusable file for ChatGPT, Claude or your trackers.
- `master_record.md`: the same content as readable tables.
- `shifts.csv`: the canonical table, ready for a spreadsheet.
- `audit_flags.csv`: one row per issue, with the estimated £ at stake.

## Schema

`shift_id, date (YYYY-MM-DD), day_of_week, depot_or_location, shift_type (Day/Night/Overtime/Bank Holiday/Weekend), scheduled_start, scheduled_end, actual_start, actual_end, unpaid_break_mins, total_paid_hours, hourly_rate_gbp, gross_pay_gbp, status (Scheduled/Pending Approval/Approved/Paid), notes`

Times are converted to UK local time. Shifts that cross midnight are handled. Paid hours and gross pay are filled in from times and rate when the portal leaves them out, and a note records this.

## Audit checks

| Check | Severity | What it catches |
|---|---|---|
| `missing_timesheet` | high | A past shift that still shows Scheduled more than N days later |
| `unapproved_timesheet` | high | A timesheet pending approval for more than N days |
| `hours_vs_logged` | high | Clock-in/out time minus break is more than the approved paid hours |
| `hours_vs_scheduled` | medium/info | Paid hours differ from the booked hours |
| `rate_below_expected` | high | Rate is below your rate card for that shift type |
| `night_rate_not_applied` | high | At least N hours fall in the night window but the shift isn't typed Night |
| `bank_holiday_rate_not_applied` | high | The shift date is a bank holiday but the shift isn't typed Bank Holiday |
| `gross_mismatch` | high/info | Gross pay is not equal to hours × rate |
| `weekly_overtime_not_applied` | medium | Weekly hours exceed your overtime threshold but no shift is typed Overtime |
| `overlap_or_duplicate` | medium | Two shifts overlap |
| `break_check`, `short_rest`, `wtr_48h` | info | Working Time Regulations sanity checks (20-minute break, 11-hour daily rest, 48-hour week) |

Weekly totals show worked and paid hours, scheduled hours, the variance, gross pay, effective £/hour, overtime and night hours, unapproved £, missing timesheets and upcoming shifts.

These flags are prompts to check a shift, not legal conclusions. Raise a disputed shift with your agency's payroll team, with the shift ID and the clock times.
