import "./casual.css";
import { Suspense } from "react";
import CasualGame from "../../components/CasualGame";
import SeoContent from "../../components/SeoContent";
import { breadcrumbJsonLd, buildPageMetadata } from "../../lib/seo";

export const metadata = buildPageMetadata({
  title: "Unlimited Genius Square Puzzles Online, Easy to Insane",
  description:
    "Play Genius Square online with unlimited free Blocker Rush puzzles. Choose easy, medium, hard or insane boards, or load a puzzle by ID, and train your solve speed on this Genius Square–style block puzzle.",
  path: "/casual",
});

export default function CasualPage() {
  return (
    <>
      <Suspense fallback={<div>Loading...</div>}>
        <CasualGame />
      </Suspense>
      <SeoContent
        heading="Unlimited Blocker Rush practice puzzles"
        jsonLd={[breadcrumbJsonLd(["Casual practice", "/casual"])]}
      >
        <p>
          Casual mode gives you as many Blocker Rush boards as you want. Every
          puzzle uses the same rules as the daily challenge: fit all nine pieces
          into a 6×6 grid around seven blockers. There is no streak to protect,
          so it is the place to learn shapes and get faster.
        </p>
        <h3>Difficulty levels</h3>
        <ul>
          <li>
            <strong>Easy</strong>: more than 50 different solutions, so most
            starts lead somewhere.
          </li>
          <li>
            <strong>Medium</strong>: 11 to 50 solutions.
          </li>
          <li>
            <strong>Hard</strong>: 4 to 10 solutions. Plan your large pieces
            first.
          </li>
          <li>
            <strong>Insane</strong>: only 1 to 3 solutions. Every placement
            counts.
          </li>
        </ul>
        <p>
          Every board has a puzzle ID, so you can replay one or send it to a
          friend.
        </p>
        <h3>A 15-minute training session</h3>
        <ol>
          <li>
            <strong>Two easy boards, no hurry.</strong> Say the name of the
            space you&apos;re filling: a corner, a dead end, an open block. You&apos;re
            training your eyes, not your hands.
          </li>
          <li>
            <strong>One medium board, big pieces first.</strong> Put down the
            Long Line, the Square, the Fork and the Shift before anything
            smaller. Notice which one caused the trouble.
          </li>
          <li>
            <strong>The same board again.</strong> Use its puzzle ID, and begin
            in a different place.
          </li>
          <li>
            <strong>One hard board against the clock.</strong> If you&apos;re
            still stuck after five minutes, clear it and start with the piece
            you placed last.
          </li>
        </ol>
        <h3>When to move up a level</h3>
        <p>
          Move up when you finish three boards in a row without clearing the
          whole grid. Go back down whenever it stops being fun. The step from
          medium to hard is the big one. With a dozen solutions you can often
          repair a mistake at the end, and with four you usually have to spot it
          much earlier.
        </p>
      </SeoContent>
    </>
  );
}
