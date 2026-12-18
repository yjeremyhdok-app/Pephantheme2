import { useAppState } from "@/hooks/use-app-state";
import { useGetRecords, useGetWorkers, useGetGardenOwners } from "@/lib/local-api-hooks";
import { format, parseISO } from "date-fns";
import { Printer as PrinterIcon } from "lucide-react";
import { useT } from "@/hooks/use-language";
import { getDayName } from "@/lib/day-utils";
import { CN } from "@/theme/cornerNook";
import { PastelAvatar } from "@/components/corner-nook/CornerNookPrimitives";

export default function PrintPage() {
  const { workerId } = useAppState();
  const t = useT();

  const { data: records, isLoading } = useGetRecords(
    { workerId: workerId ?? undefined },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    { query: { enabled: !!workerId } as any }
  );

  const { data: workers } = useGetWorkers();
  const { data: gardenOwners } = useGetGardenOwners();

  if (!workerId) {
    return (
      <div
        className="flex flex-col items-center justify-center min-h-[60vh] p-6 text-center no-print"
        style={{ backgroundColor: CN.canvas, fontFamily: CN.fontBody }}
      >
        <div
          className="rounded-[30px] p-8 max-w-xs w-full flex flex-col items-center"
          style={{ backgroundColor: CN.surface }}
        >
          <div
            className="w-16 h-16 rounded-full flex items-center justify-center mb-4"
            style={{ backgroundColor: CN.well, color: CN.secondary }}
          >
            <PrinterIcon className="w-7 h-7" />
          </div>
          <h2
            className="text-[19px] font-extrabold mb-1.5"
            style={{ color: CN.ink, fontFamily: CN.fontRounded }}
          >
            Chưa chọn tốp hái
          </h2>
          <p className="text-[13.5px] font-medium" style={{ color: CN.secondary }}>
            Vui lòng chọn tốp hái để in báo cáo.
          </p>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div
        className="p-10 text-center no-print font-semibold"
        style={{ color: CN.secondary, backgroundColor: CN.canvas, fontFamily: CN.fontRounded }}
      >
        Đang tải...
      </div>
    );
  }
  if (!records || records.length === 0) {
    return (
      <div
        className="p-10 text-center no-print font-semibold"
        style={{ color: CN.secondary, backgroundColor: CN.canvas, fontFamily: CN.fontRounded }}
      >
        Chưa có dữ liệu
      </div>
    );
  }

  const worker = workers?.find(w => w.id === workerId);
  const sortedRecords = [...records].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  const maxCols = Math.max(...records.map(r => r.columns.length));
  const grandTotal = records.reduce((sum, r) => sum + r.totalKg, 0);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="p-4 min-h-screen print-container pb-32"
      style={{ backgroundColor: CN.canvas, fontFamily: CN.fontBody }}
    >
      {/* Screen-only Corner Nook controls & preview */}
      <div className="no-print space-y-3 mb-6">
        <div
          className="rounded-[28px] p-5 flex items-center gap-4"
          style={{ backgroundColor: CN.surface }}
        >
          <PastelAvatar name={worker?.name ?? "?"} seed={worker?.id ?? worker?.name} size={52} />
          <div className="flex-1 min-w-0">
            <p
              className="text-[12px] font-bold uppercase tracking-wide"
              style={{ color: CN.secondary, fontFamily: CN.fontRounded }}
            >
              Bản xem trước báo cáo
            </p>
            <h3
              className="font-extrabold text-[20px] truncate leading-tight mt-0.5"
              style={{ color: CN.ink, fontFamily: CN.fontRounded }}
            >
              {worker?.name}
            </h3>
            <p
              className="text-[13.5px] font-bold tabular-nums mt-1"
              style={{ color: CN.secondary, fontFamily: CN.fontRounded }}
            >
              {records.length} ngày · {grandTotal} kg
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handlePrint}
          className="w-full py-4 rounded-full font-extrabold text-[15px] flex items-center justify-center gap-2 active:scale-[0.98] transition-transform cursor-pointer"
          style={{
            backgroundColor: CN.ink,
            color: CN.inkInverse,
            fontFamily: CN.fontRounded,
          }}
        >
          <PrinterIcon className="w-5 h-5" />
          In báo cáo / Lưu PDF
        </button>

        <p className="text-[12.5px] text-center font-medium" style={{ color: CN.secondary }}>
          Nhấn nút In để xem bảng chi tiết.
        </p>
      </div>

      {/* Print-only table layout (preserved intact) */}
      <div className="print-only block bg-white text-black">
        <div className="text-center mb-6">
          <h1 className="text-2xl font-bold uppercase mb-2">Báo Cáo Thu Hoạch</h1>
          <p className="text-lg">Tốp hái: <strong>{worker?.name}</strong></p>
        </div>

        <table className="w-full text-sm border-collapse mb-8">
          <thead>
            <tr>
              <th className="border p-2">Ngày</th>
              <th className="border p-2">{t("day_col")}</th>
              <th className="border p-2">{t("garden_label")}</th>
              {Array.from({ length: maxCols }).map((_, i) => (
                <th key={i} className="border p-2">Cột {i + 1} (kg)</th>
              ))}
              <th className="border p-2 font-bold bg-gray-100">Tổng (kg)</th>
            </tr>
          </thead>
          <tbody>
            {sortedRecords.map(record => {
              const d = parseISO(record.date);
              const garden = gardenOwners?.find(g => g.id === record.gardenOwnerId)?.name || "";
              return (
                <tr key={record.id}>
                  <td className="border p-2 text-center">{format(d, "dd/MM/yyyy")}</td>
                  <td className="border p-2 text-center capitalize">{getDayName(d, t)}</td>
                  <td className="border p-2 text-center">{garden}</td>
                  {Array.from({ length: maxCols }).map((_, i) => {
                    const col = record.columns[i];
                    const colTotal = col ? col.reduce((s, v) => s + (v || 0), 0) : "-";
                    return <td key={i} className="border p-2 text-center">{colTotal}</td>;
                  })}
                  <td className="border p-2 text-center font-bold">{record.totalKg}</td>
                </tr>
              );
            })}
            <tr>
              <td colSpan={3 + maxCols} className="border p-2 text-right font-bold text-lg">Tổng Cộng:</td>
              <td className="border p-2 text-center font-bold text-lg">{grandTotal} kg</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
