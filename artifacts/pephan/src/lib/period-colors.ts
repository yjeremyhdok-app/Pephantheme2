/**
 * period-colors.ts
 * Rainbow palette for work-period calendar coloring.
 * Index 0 = oldest period, cycles every 7.
 */
export const PERIOD_RAINBOW: { bg: string; border: string; text: string }[] = [
  { bg: "#fef9c3", border: "#eab308", text: "#854d0e" }, // yellow
  { bg: "#dcfce7", border: "#22c55e", text: "#166534" }, // green
  { bg: "#dbeafe", border: "#3b82f6", text: "#1e40af" }, // blue
  { bg: "#f3e8ff", border: "#a855f7", text: "#6b21a8" }, // purple
  { bg: "#fee2e2", border: "#ef4444", text: "#991b1b" }, // red
  { bg: "#ffedd5", border: "#f97316", text: "#9a3412" }, // orange
  { bg: "#cffafe", border: "#06b6d4", text: "#155e75" }, // cyan
];

/**
 * A single CSS gradient blending all 7 rainbow colours — applied to every
 * closed-period day cell so they all look identical (rainbow-blended).
 */
export const PERIOD_RAINBOW_GRADIENT =
  "linear-gradient(135deg, #fef9c3 0%, #dcfce7 16.67%, #dbeafe 33.33%, #f3e8ff 50%, #fee2e2 66.67%, #ffedd5 83.33%, #cffafe 100%)";

/** Border colour used for closed-period cells (amber gold). */
export const PERIOD_RAINBOW_BORDER = "#f59e0b";

/**
 * Given a sorted list of periods (oldest first) and a date string,
 * return the index of the period this date belongs to, or -1 for current period.
 */
export function getPeriodIndexForDate(
  periods: { startDate: string; endDate: string }[],
  dateStr: string
): number {
  for (let i = 0; i < periods.length; i++) {
    if (dateStr >= periods[i].startDate && dateStr <= periods[i].endDate) {
      return i;
    }
  }
  return -1; // belongs to current (open) period
}
