"""Canonical shift record schema (the 'master record')."""

COLUMNS = [
    "shift_id",
    "date",               # YYYY-MM-DD (local UK date the shift starts)
    "day_of_week",
    "depot_or_location",
    "shift_type",         # Day | Night | Overtime | Bank Holiday | Weekend
    "scheduled_start",    # HH:MM
    "scheduled_end",      # HH:MM
    "actual_start",       # HH:MM
    "actual_end",         # HH:MM
    "unpaid_break_mins",
    "total_paid_hours",
    "hourly_rate_gbp",
    "gross_pay_gbp",
    "status",             # Scheduled | Pending Approval | Approved | Paid
    "notes",
]

STATUSES = ["Scheduled", "Pending Approval", "Approved", "Paid"]
SHIFT_TYPES = ["Day", "Night", "Overtime", "Bank Holiday", "Weekend"]

# Raw status words seen in timesheet/booking apps -> canonical status.
STATUS_ALIASES = {
    "scheduled": "Scheduled", "booked": "Scheduled", "confirmed": "Scheduled",
    "upcoming": "Scheduled", "accepted": "Scheduled", "allocated": "Scheduled",
    "pending": "Pending Approval", "pending approval": "Pending Approval",
    "submitted": "Pending Approval", "awaiting approval": "Pending Approval",
    "awaiting": "Pending Approval", "unapproved": "Pending Approval",
    "completed": "Pending Approval", "worked": "Pending Approval",
    "approved": "Approved", "authorised": "Approved", "authorized": "Approved",
    "signed off": "Approved", "invoiced": "Approved",
    "paid": "Paid", "processed": "Paid", "payroll": "Paid",
}


def empty_record():
    return {c: None for c in COLUMNS}
