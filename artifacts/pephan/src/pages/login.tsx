import { useFirebaseAuth } from "@/hooks/use-firebase-auth";
import { useT } from "@/hooks/use-language";
import { ArrowRight, Loader2 } from "lucide-react";
import { motion } from "framer-motion";
import { CN } from "@/theme/cornerNook";
import { PephanLogoMark, PephanWordmark } from "@/components/corner-nook/PephanLogoMark";

export default function LoginPage() {
  const { signInWithGoogle, enterGuestMode, error, authLoading } = useFirebaseAuth();
  const t = useT();

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center px-5 py-10"
      style={{ backgroundColor: CN.canvas, fontFamily: CN.fontBody }}
    >
      {/* Brand mark & Wordmark */}
      <motion.div
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-10 flex flex-col items-center text-center gap-3"
      >
        <PephanLogoMark size={80} variant="dark" />
        <PephanWordmark size="lg" variant="dark" />
        <p className="text-[14px] font-medium" style={{ color: CN.secondary }}>
          {t("login_sub")}
        </p>
      </motion.div>

      {/* Sign-in card */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.08 }}
        className="w-full max-w-sm space-y-3"
      >
        <button
          type="button"
          onClick={signInWithGoogle}
          disabled={authLoading}
          className="w-full rounded-[28px] px-5 py-4 flex items-center gap-4 transition-transform active:scale-[0.97] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
          style={{ backgroundColor: CN.surface }}
        >
          <div
            className="w-11 h-11 rounded-full flex items-center justify-center shrink-0"
            style={{ backgroundColor: CN.canvas }}
          >
            {authLoading ? (
              <Loader2 className="w-5 h-5 animate-spin" style={{ color: CN.ink }} />
            ) : (
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/>
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
              </svg>
            )}
          </div>
          <div className="flex-1 text-left min-w-0">
            <p
              className="font-extrabold text-[15px] leading-tight truncate"
              style={{ color: CN.ink, fontFamily: CN.fontRounded }}
            >
              {t("login_google_title")}
            </p>
            <p className="text-[12px] font-medium mt-0.5 truncate" style={{ color: CN.secondary }}>
              {t("login_google_sub")}
            </p>
          </div>
          <div
            className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
            style={{ backgroundColor: CN.ink, color: CN.inkInverse }}
          >
            <ArrowRight className="w-4 h-4" />
          </div>
        </button>

        {error && (
          <motion.p
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-[13px] font-medium flex items-center gap-2 px-3 py-2 rounded-[18px]"
            style={{ backgroundColor: CN.accentSoft, color: CN.accent }}
          >
            <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: CN.accent }} />
            {error}
          </motion.p>
        )}

        <div className="text-center pt-2">
          <button
            type="button"
            onClick={enterGuestMode}
            className="text-[13.5px] font-semibold px-4 py-2 rounded-full transition-colors cursor-pointer"
            style={{ color: CN.secondary, fontFamily: CN.fontRounded }}
          >
            {t("login_guest_title")}
          </button>
        </div>
      </motion.div>

      <p className="mt-10 text-[12px] font-medium text-center" style={{ color: CN.tertiary }}>
        Y Jorim Hdok · PEPHAN v1.0
      </p>
    </div>
  );
}
