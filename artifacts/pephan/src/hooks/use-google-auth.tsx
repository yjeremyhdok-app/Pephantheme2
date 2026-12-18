import { useState, useEffect, createContext, useContext, useCallback } from "react";

export type GoogleUser = {
  name: string;
  email: string;
  picture: string;
  sub: string;
};

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (cfg: object) => void;
          prompt: (cb?: (n: any) => void) => void;
          revoke: (email: string, cb: () => void) => void;
          renderButton: (el: HTMLElement, cfg: object) => void;
        };
      };
    };
    googleGsiLoaded?: boolean;
  }
}

function parseJwt(token: string): any {
  try {
    return JSON.parse(atob(token.split(".")[1]));
  } catch {
    return null;
  }
}

function getClientId(): string | null {
  const fromEnv = (import.meta as any).env?.VITE_GOOGLE_CLIENT_ID as string | undefined;
  if (fromEnv && fromEnv.trim()) return fromEnv.trim();
  const fromLocal = localStorage.getItem("pephan_google_client_id");
  if (fromLocal && fromLocal.trim()) return fromLocal.trim();
  return null;
}

type GoogleAuthCtx = {
  user: GoogleUser | null;
  clientId: string | null;
  signIn: () => void;
  signOut: () => void;
  setClientId: (id: string) => void;
  clearClientId: () => void;
  isGsiReady: boolean;
};

const GoogleAuthContext = createContext<GoogleAuthCtx | null>(null);

export function GoogleAuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<GoogleUser | null>(() => {
    try {
      const saved = localStorage.getItem("pephan_google_user");
      return saved ? JSON.parse(saved) : null;
    } catch { return null; }
  });
  const [clientId, setClientIdState] = useState<string | null>(getClientId);
  const [isGsiReady, setIsGsiReady] = useState(false);

  const initGoogle = useCallback((cid: string) => {
    if (!window.google) return;
    window.google.accounts.id.initialize({
      client_id: cid,
      callback: (response: any) => {
        const payload = parseJwt(response.credential);
        if (payload) {
          const u: GoogleUser = {
            name: payload.name,
            email: payload.email,
            picture: payload.picture,
            sub: payload.sub,
          };
          setUser(u);
          localStorage.setItem("pephan_google_user", JSON.stringify(u));
        }
      },
      auto_select: false,
      cancel_on_tap_outside: true,
    });
    setIsGsiReady(true);
  }, []);

  useEffect(() => {
    if (!clientId) return;
    if (window.google) {
      initGoogle(clientId);
    } else {
      const existing = document.getElementById("gsi-script");
      if (!existing) {
        const script = document.createElement("script");
        script.id = "gsi-script";
        script.src = "https://accounts.google.com/gsi/client";
        script.async = true;
        script.defer = true;
        script.onload = () => initGoogle(clientId);
        document.head.appendChild(script);
      } else {
        existing.addEventListener("load", () => initGoogle(clientId));
      }
    }
  }, [clientId, initGoogle]);

  const signIn = () => {
    if (!clientId || !window.google) return;
    window.google.accounts.id.prompt();
  };

  const signOut = () => {
    const email = user?.email;
    setUser(null);
    localStorage.removeItem("pephan_google_user");
    if (window.google && email) {
      window.google.accounts.id.revoke(email, () => {});
    }
  };

  const setClientId = (id: string) => {
    localStorage.setItem("pephan_google_client_id", id.trim());
    setClientIdState(id.trim());
    setIsGsiReady(false);
  };

  const clearClientId = () => {
    localStorage.removeItem("pephan_google_client_id");
    setClientIdState(null);
    setIsGsiReady(false);
  };

  return (
    <GoogleAuthContext.Provider value={{ user, clientId, signIn, signOut, setClientId, clearClientId, isGsiReady }}>
      {children}
    </GoogleAuthContext.Provider>
  );
}

export function useGoogleAuth() {
  const ctx = useContext(GoogleAuthContext);
  if (!ctx) throw new Error("useGoogleAuth must be used inside GoogleAuthProvider");
  return ctx;
}
