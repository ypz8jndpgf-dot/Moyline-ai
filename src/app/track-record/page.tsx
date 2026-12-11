import { getTrackRecord } from "@/lib/store";
import { getRecordAnalytics } from "@/lib/records";
import { clvMovementsForPicks } from "@/lib/clv";
import { CALIBRATION } from "@/lib/calibration";
import { getLeansEntries, leansEntryUnits, leansTally } from "@/lib/leans";
import RecordTabs from "./record-tabs";

export const dynamic = "force-dynamic";

export default async function TrackRecordPage() {
  const [rec, analytics, leansEntries] = await Promise.all([
    getTrackRecord(),
    getRecordAnalytics(),
    getLeansEntries().catch(() => []),
  ]);
  const clvByPick = await clvMovementsForPicks(rec.picks);
  // Leans Ledger rows (#106): newest first, per-row units computed by
  // the same helper the tally sums, so the section ties out exactly.
  const leansRows = [...leansEntries]
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
    .map((e) => ({
      date: e.date,
      game: e.game,
      play: e.play,
      price: e.price,
      result: e.result,
      final: e.final,
      units: Math.round(leansEntryUnits(e) * 100) / 100,
    }));
  return (
    <RecordTabs
      rec={rec}
      analytics={analytics}
      clvByPick={clvByPick}
      calibration={CALIBRATION}
      leansRows={leansRows}
      leansTally={leansTally(leansEntries)}
    />
  );
}
