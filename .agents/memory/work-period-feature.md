---
name: Work-period feature (Kết thúc đợt làm)
description: How the end-work-period feature is designed and where it lives.
---

## Design decision
Periods store only `{ id, startDate, endDate }` — NO attendance snapshot.
The `lcAttendance` key stays cumulative across all periods.
Periods define date-range boundaries; attendance for closed periods is read from the same shared attendance object filtered by date.

**Why:** Snapshotting attendance per period would duplicate data and cause divergence bugs if attendance is edited retroactively. Date-range slicing is simpler and stays consistent.

## Storage key
`workerKeys.lcPeriods(uid, wid, gid)` → `pephan_lc_periods_${uid}_w${wid}_g${gid}`
Array of `WorkPeriod = { id: string; startDate: string; endDate: string }`.

## Calendar coloring
`PERIOD_RAINBOW` (7 colors) in `src/lib/period-colors.ts`.
`getPeriodIndexForDate(periods, dateStr)` returns index or -1 for current period.
Applied in `today-lam-cong.tsx` calendar day render; current period uses accent color.

## How to apply
- `endPeriod(endDate)` in `use-lam-cong.tsx` — returns false if no worked days in range.
- History: closed periods shown newest-first as collapsible `PeriodHistorySection` in `LamCongHistory`; current entries below.
- Totals (`LamCongTotals`): `selectedPeriodId` state + `activeEntries` memo scopes all stats and print to the selected period.
