export function getDayName(date: Date, t: (k: any) => string): string {
  const keys = ["day_sun", "day_mon", "day_tue", "day_wed", "day_thu", "day_fri", "day_sat"];
  return t(keys[date.getDay()] as any);
}
