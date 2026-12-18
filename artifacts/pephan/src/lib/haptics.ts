const canVibrate = () =>
  typeof navigator !== "undefined" && "vibrate" in navigator;

export const haptics = {
  light:   () => canVibrate() && navigator.vibrate(8),
  medium:  () => canVibrate() && navigator.vibrate(18),
  heavy:   () => canVibrate() && navigator.vibrate(35),
  success: () => canVibrate() && navigator.vibrate([10, 40, 10]),
  error:   () => canVibrate() && navigator.vibrate([30, 60, 30]),
  select:  () => canVibrate() && navigator.vibrate(6),
};
