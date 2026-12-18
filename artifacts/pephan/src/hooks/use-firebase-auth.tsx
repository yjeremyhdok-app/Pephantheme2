// Offline stub — Firebase auth removed. Always returns a local "offline" session.
import { createContext, useContext, type ReactNode } from "react";

type FirebaseAuthCtx = {
  user: null;
  loading: false;
  isGuest: true;
  enterGuestMode: () => void;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  error: string;
  setError: (e: string) => void;
  authLoading: false;
  firebaseConfigured: false;
};

const FirebaseAuthContext = createContext<FirebaseAuthCtx | null>(null);

export function FirebaseAuthProvider({ children }: { children: ReactNode }) {
  const value: FirebaseAuthCtx = {
    user: null,
    loading: false,
    isGuest: true,
    enterGuestMode: () => {},
    signInWithGoogle: async () => {},
    signOut: async () => {},
    error: "",
    setError: () => {},
    authLoading: false,
    firebaseConfigured: false,
  };
  return (
    <FirebaseAuthContext.Provider value={value}>
      {children}
    </FirebaseAuthContext.Provider>
  );
}

export function useFirebaseAuth() {
  const ctx = useContext(FirebaseAuthContext);
  if (!ctx) throw new Error("useFirebaseAuth must be inside FirebaseAuthProvider");
  return ctx;
}
