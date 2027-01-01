import { getTrackRecord } from "@/lib/store";
import { getRecordAnalytics } from "@/lib/records";
import { clvMovementsForPicks } from "@/lib/clv";
import { CALIBRATION } from "@/lib/calibration";
import { getLeansEntries, leansEntryUnits, leansTally } from "@/lib/leans";
import { getLongshotEntries, longshotTally } from "@/lib/longshot";
import { RECORD_START, inArchive2026 } from "@/lib/record-epoch";
import { getArchivedBankroll } from "@/lib/paper";
import RecordTabs from "./record-tabs";

export const dynamic = "force-dynamic";

export default async function TrackRecordPage() {
  const [rec, analytics, leansEntries, longshotEntries, archivedBankroll] =
    await Promise.all([
      getTrackRecord(),
      getRecordAnalytics(),
      getLeansEntries().catch(() => []),
      getLongshotEntries().catch(() => []),
      getArchivedBankroll().catch(() => null),
    ]);
  const clvByPick = await clvMovementsForPicks(rec.picks);
  // Leans Ledger rows (#106): newest first, per-row units computed by
  // the same helper the tally sums, so the section ties out exactly.
  const toLeansRows = (entries: typeof leansEntries) =>
    [...entries]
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
  // Current epoch vs frozen 2026 archive, split once here so every
  // tally below is computed on exactly the rows it renders.
  const currentLeans = leansEntries.filter((e) => e.date >= RECORD_START);
  const archiveLeans = leansEntries.filter((e) => inArchive2026(e.date));
  const currentLongshots = longshotEntries.filter(
    (e) => e.date >= RECORD_START
  );
  const archiveLongshots = longshotEntries.filter((e) =>
    inArchive2026(e.date)
  );
  return (
    <RecordTabs
      rec={rec}
      analytics={analytics}
      clvByPick={clvByPick}
      calibration={CALIBRATION}
      leansRows={toLeansRows(currentLeans)}
      leansTally={leansTally(currentLeans)}
      archiveLeansRows={toLeansRows(archiveLeans)}
      archiveLeansTally={leansTally(archiveLeans)}
      longshotRows={currentLongshots}
      longshotTally={longshotTally(currentLongshots)}
      archiveLongshotRows={archiveLongshots}
      archiveLongshotTally={longshotTally(archiveLongshots)}
      archivedBankroll={archivedBankroll}
    />
  );
}
