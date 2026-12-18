---
name: Work-period boundaries
description: Durable rules for closed/open work-period date handling in PEPHAN.
---

Closed work periods should retain the exact recorded work dates at the moment they are closed, not only a start/end range inferred from the currently visible screen. The calendar boundary is directional: `>` belongs on the closed period's final date, while `<` belongs on the first date of the following open period.

**Why:** Filtering only the visible/current records caused earlier dates in the same period to disappear after closing, and reversed boundary icons made the new period look like part of the old one.

**How to apply:** When adding period history, hydrate older range-only periods from stored records/attendance, persist exact dates for new periods, and use one shared date filter for history, totals, summaries, and calendar markers.
