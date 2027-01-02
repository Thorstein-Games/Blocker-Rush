import "./multiplayer.css";
import { Suspense } from "react";
import MultiplayerGame from "../../components/multiplayer/MultiplayerGame";
import SeoContent from "../../components/SeoContent";
import { breadcrumbJsonLd, buildPageMetadata } from "../../lib/seo";

export const metadata = buildPageMetadata({
  title: "Genius Square Online Multiplayer – Race Friends Free",
  description:
    "Play Genius Square online multiplayer: race friends or other players on the same Blocker Rush board in real time. Join public matchmaking or create a private room with custom rounds and difficulty. Free, no account needed.",
  path: "/multiplayer",
});

export default function MultiplayerPage() {
  return (
    <>
      <Suspense fallback={<div>Loading...</div>}>
        <MultiplayerGame />
      </Suspense>
      <SeoContent
        heading="Play Genius Square online multiplayer"
        jsonLd={[breadcrumbJsonLd(["Multiplayer", "/multiplayer"])]}
      >
        <p>
          Blocker Rush multiplayer is Genius Square online with friends:
          everyone in the room gets the same 6×6 board with the
          same seven blockers. The first player to fit all nine pieces wins the
          round. You can watch your opponents&apos; progress as you play.
        </p>
        <h3>Ways to play</h3>
        <ul>
          <li>
            <strong>Public matchmaking</strong>: join an open room and play
            right away.
          </li>
          <li>
            <strong>Private rooms</strong>: create a room, pick the number of
            rounds and a difficulty for each one, and share the room code with
            friends.
          </li>
        </ul>
        <h3>How a race works</h3>
        <p>
          A room holds up to eight players. When the host starts, everyone sees
          the same blockers at the same moment. Each round has a fresh board.
          Nobody can touch your pieces and you can&apos;t touch theirs, so the
          only thing slowing you down is you.
        </p>
        <h3>Racing is a different skill</h3>
        <ul>
          <li>
            <strong>Look before you grab.</strong> Three seconds spent finding
            the tightest corner saves more time than placing the first piece
            quickly.
          </li>
          <li>
            <strong>Don&apos;t watch the others.</strong> Somebody with eight
            pieces down may have to take five of them up again. An almost full
            board isn&apos;t nearly finished until the last piece fits.
          </li>
          <li>
            <strong>Undo little and often.</strong> If the last two pieces
            won&apos;t go, lift the three nearest to the gap instead of clearing
            everything.
          </li>
        </ul>
        <h3>Setting up a fair match</h3>
        <p>
          If one of you plays every day, begin with easy boards. They have many
          solutions, which leaves more to luck and gives a newcomer a chance.
          Make the rounds harder as you go and finish on an insane one. For a
          group of mixed ages, five short rounds are kinder than one long one,
          because nobody is out of the game for long.
        </p>
        <p>
          No sign-up or download is needed. Enter a name and start playing on
          your phone or computer.
        </p>
      </SeoContent>
    </>
  );
}
