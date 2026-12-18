import { IcoCaPheLogo, IcoTieuLogo } from "@/components/icons/AppIcons";
import { useT } from "@/hooks/use-language";
import { CN } from "@/theme/cornerNook";

interface JobTypeBadgeProps {
  jobType: string | null;
}

export function JobTypeBadge({ jobType }: JobTypeBadgeProps) {
  const t = useT();

  if (jobType === "hai_ca_phe") {
    return (
      <span
        className="inline-flex items-center gap-1.5 text-[11.5px] font-bold px-2.5 py-1 rounded-full leading-none"
        style={{
          backgroundColor: CN.well,
          color: CN.ink,
          fontFamily: CN.fontRounded,
        }}
      >
        <IcoCaPheLogo className="w-3.5 h-3.5 shrink-0" />
        {t("job_hai_ca_phe")}
      </span>
    );
  }

  if (jobType === "hai_tieu") {
    return (
      <span
        className="inline-flex items-center gap-1.5 text-[11.5px] font-bold px-2.5 py-1 rounded-full leading-none"
        style={{
          backgroundColor: CN.ink,
          color: CN.inkInverse,
          fontFamily: CN.fontRounded,
        }}
      >
        <IcoTieuLogo className="w-3.5 h-3.5 shrink-0" />
        {t("job_hai_tieu")}
      </span>
    );
  }

  return null;
}
