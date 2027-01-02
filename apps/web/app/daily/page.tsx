import DailyArchive from "../../components/DailyArchive";
import SeoContent from "../../components/SeoContent";
import { breadcrumbJsonLd, buildPageMetadata } from "../../lib/seo";

export const metadata = buildPageMetadata({
  title: "Past Genius Square Daily Puzzles – Archive",
  description:
    "Missed a day? Play every past Blocker Rush daily puzzle, from easy Sundays to insane Saturdays. Free Genius Square–style block puzzles with a solve timer.",
  path: "/daily",
});

export default function DailyArchivePage() {
  return (
    <>
      <DailyArchive />
      <SeoContent
        heading="The Blocker Rush daily puzzle archive"
        jsonLd={[breadcrumbJsonLd(["Past daily puzzles", "/daily"])]}
      >
        <p>
          Every Blocker Rush daily puzzle stays playable here after its day is
          over. Difficulty follows the week: Sunday and Monday are easy,
          Tuesday and Wednesday are medium, Thursday and Friday are hard, and
          Saturday is insane. Catch up on the days you missed. Past puzzles
          have their own timer and don&apos;t change your daily streak.
        </p>
        <h3>Pick a day to match your mood</h3>
        <ul>
          <li>
            <strong>Learning the game?</strong> Play a few Sundays in a row.
            Those boards have more than 50 solutions each, so a wrong turn
            rarely ruins anything.
          </li>
          <li>
            <strong>Short of time?</strong> A Tuesday or Wednesday is a proper
            puzzle that still fits in a tea break.
          </li>
          <li>
            <strong>Feeling brave?</strong> Collect Saturdays. Each has three
            solutions at most, and some have only one.
          </li>
        </ul>
        <h3>Settle it with a friend</h3>
        <p>
          Everyone gets the same board for a given date, so the archive makes a
          good duel. Agree on a day neither of you has played, perhaps
          somebody&apos;s birthday, and start at the same moment. Compare times at
          the end. To race live on one screen each, use multiplayer instead.
        </p>
        <h3>Play an old favourite again</h3>
        <p>
          Your second attempt at a board says more than your first. If you
          finish much faster, you remembered where the big pieces went. If you
          don&apos;t, try starting from a different corner. Every board except
          the very hardest has several answers, and finding a second one is a
          puzzle of its own.
        </p>
        <h3>About your streak</h3>
        <p>
          A streak counts days you solved on the day itself. Solving last
          Thursday&apos;s board today is good practice, but it won&apos;t mend a
          gap. The next board arrives at midnight in your own time zone.
        </p>
      </SeoContent>
    </>
  );
}
