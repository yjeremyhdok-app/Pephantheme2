const PIN_KEY = "pephan_delete_pin";

export function getStoredPin(): string | null {
  try { return localStorage.getItem(PIN_KEY) || null; } catch { return null; }
}
export function savePin(pin: string) {
  try { localStorage.setItem(PIN_KEY, pin); } catch {}
}
export function clearPin() {
  try { localStorage.removeItem(PIN_KEY); } catch {}
}
export function hasPin(): boolean {
  return !!getStoredPin();
}
export function verifyPin(pin: string): boolean {
  const stored = getStoredPin();
  return !!stored && stored === pin;
}
