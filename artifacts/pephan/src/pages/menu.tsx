import { useState, useEffect } from "react";
import { ChevronRight } from "lucide-react";
import { useT } from "@/hooks/use-language";
import { useLocation } from "wouter";
import { IcoCaiDat, IcoThongTin, IcoMenu } from "@/components/icons/AppIcons";
import { motion } from "framer-motion";
import { sound } from "@/lib/sound";
import { haptics } from "@/lib/haptics";
import { CN } from "@/theme/cornerNook";
import { PastelAvatar } from "@/components/corner-nook/CornerNookPrimitives";

function getNickname(): string | null {
  try { return localStorage.getItem("pephan_nickname") ?? null; } catch { return null; }
}

export default function MenuPage() {
  const t = useT();
  const [, navigate] = useLocation();
  const [nickname, setNickname] = useState<string | null>(getNickname);

  useEffect(() => {
    const sync = () => setNickname(getNickname());
    window.addEventListener("pephan:nickname-changed", sync);
    window.addEventListener("focus", sync);
    return () => {
      window.removeEventListener("pephan:nickname-changed", sync);
      window.removeEventListener("focus", sync);
    };
  }, []);

  const menuItems = [
    {
      icon: <IcoCaiDat className="w-6 h-6" />,
      label: t("menu_profile"),
      subtitle: t("settings_title") || "Tùy chỉnh hồ sơ",
      path: "/settings",
    },
    {
      icon: <IcoMenu className="w-6 h-6" />,
      label: t("menu_app_settings"),
      subtitle: t("app_settings_title") || "Giao diện & ngôn ngữ",
      path: "/app-settings",
    },
    {
      icon: <IcoThongTin className="w-6 h-6" />,
      label: t("menu_about_app"),
      subtitle: "Phiên bản & thông tin",
      path: "/about",
    },
  ];

  const greetingName = nickname?.trim() || "PEPHAN";

  return (
    <div
      className="flex flex-col min-h-full pb-32 pt-3 px-4 gap-3 landscape:flex-row landscape:flex-wrap landscape:pb-6 landscape:items-start"
      style={{ backgroundColor: CN.canvas, fontFamily: CN.fontBody }}
    >
      {/* ── Greeting card (Ink surface) ── */}
      <div className="w-full landscape:max-w-xs landscape:shrink-0">
        <motion.button
          type="button"
          whileTap={{ scale: 0.97, transition: { type: "spring", stiffness: 420 } }}
          onClick={() => {
            sound.tap();
            haptics.light();
            navigate("/settings");
          }}
          className="w-full text-left rounded-[30px] p-5 flex items-center gap-4 cursor-pointer"
          style={{
            backgroundColor: CN.cardInkBg,
            color: CN.cardInkFg,
          }}
        >
          <div className="relative shrink-0">
            <PastelAvatar name={greetingName} seed={greetingName} size={56} />
            <span
              className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full"
              style={{
                backgroundColor: CN.accent,
                border: `2.5px solid ${CN.cardInkBg}`,
              }}
              aria-hidden="true"
            />
          </div>

          <div className="flex-1 min-w-0">
            <p
              className="font-extrabold text-[19px] leading-tight truncate tracking-[-0.015em]"
              style={{ color: CN.cardInkFg, fontFamily: CN.fontRounded }}
            >
              {t("menu_greeting")}{nickname ? `, ${nickname}` : ""}
            </p>
            <p
              className="text-[13px] font-medium mt-1 truncate"
              style={{ color: CN.cardInkMuted }}
            >
              {t("menu_greeting_sub")}
            </p>
          </div>

          <div
            className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
            style={{ backgroundColor: "rgba(255,255,255,0.12)" }}
          >
            <ChevronRight className="w-4.5 h-4.5" style={{ color: CN.cardInkFg }} />
          </div>
        </motion.button>
      </div>

      {/* ── Menu items ── */}
      <div className="flex flex-col gap-2.5 landscape:flex-1 landscape:min-w-0">
        {menuItems.map((item, i) => (
          <motion.button
            key={item.path}
            type="button"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.04 }}
            whileTap={{ scale: 0.97, transition: { type: "spring", stiffness: 420 } }}
            onClick={() => {
              sound.tap();
              haptics.light();
              navigate(item.path);
            }}
            className="w-full text-left rounded-[26px] p-4 flex items-center gap-3.5 cursor-pointer"
            style={{ backgroundColor: CN.surface }}
          >
            <div
              className="w-12 h-12 rounded-full flex items-center justify-center shrink-0"
              style={{ backgroundColor: CN.well, color: CN.ink }}
            >
              {item.icon}
            </div>

            <div className="flex-1 min-w-0">
              <p
                className="font-extrabold text-[17px] leading-tight truncate"
                style={{ color: CN.ink, fontFamily: CN.fontRounded }}
              >
                {item.label}
              </p>
              <p
                className="text-[13px] font-medium truncate mt-0.5"
                style={{ color: CN.secondary }}
              >
                {item.subtitle}
              </p>
            </div>

            <div
              className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
              style={{ backgroundColor: CN.canvas, color: CN.secondary }}
            >
              <ChevronRight className="w-4 h-4" />
            </div>
          </motion.button>
        ))}
      </div>
    </div>
  );
}
