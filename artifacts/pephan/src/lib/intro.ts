const INTRO_KEY = "pephan_intro_seen_v1";

export function hasSeenIntro(): boolean {
  return localStorage.getItem(INTRO_KEY) === "true";
}

export function markIntroSeen() {
  localStorage.setItem(INTRO_KEY, "true");
}
