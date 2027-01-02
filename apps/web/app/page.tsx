import { withBasePath } from "../lib/basePath";
import catalog from "../lib/catalog.json";
import DailyGame from "../components/DailyGame";
import SeoContent from "../components/SeoContent";
import { type Faq, buildPageMetadata, videoGameJsonLd } from "../lib/seo";

export const metadata = buildPageMetadata({
  title: catalog.title,
  absoluteTitle: true,
  description: catalog.description,
  path: "/",
});

const faqs: Faq[] = [
  {
    question: "What is Blocker Rush?",
    answer:
      "Blocker Rush is a free online block-placement puzzle. Seven squares of a 6×6 board are blocked, and you have to fit all nine pieces into the remaining 29 squares. It plays like the board game The Genius Square, right in your browser.",
  },
  {
    question: "Can I play The Genius Square online?",
    answer:
      "Yes. Blocker Rush is a free way to play Genius Square online: the same idea of fitting nine pieces around blockers on a 6×6 board, in your browser on any phone, tablet or computer. There's a daily puzzle, unlimited practice boards and online multiplayer.",
  },
  {
    question: "Can I play Genius Square online multiplayer with friends?",
    answer:
      "Yes. In multiplayer everyone in the room gets the same board and the first to fit all nine pieces wins the round. Create a private room and share the code with friends, or join a public match.",
  },
  {
    question: "Is Blocker Rush the official Genius Square game?",
    answer:
      "No. Blocker Rush is an independent game inspired by The Genius Square. It isn't affiliated with or endorsed by The Happy Puzzle Company. The Genius Square is a trademark of its respective owner.",
  },
  {
    question: "How often is there a new daily puzzle?",
    answer:
      "A new daily puzzle unlocks every day at local midnight. Everyone gets the same board, so you can compare results with friends and keep your streak going.",
  },
  {
    question: "How hard is the daily puzzle?",
    answer:
      "Difficulty follows the week: Sunday and Monday are easy, Tuesday and Wednesday are medium, Thursday and Friday are hard, and Saturday is insane. Difficulty is measured by how many solutions a board has. Insane boards have only one to three.",
  },
  {
    question: "Does every Blocker Rush puzzle have a solution?",
    answer:
      "Yes. Every board comes from a dataset that was checked with a solver, so each puzzle has at least one way to place all nine pieces.",
  },
  {
    question: "Is Blocker Rush free? Do I need an account?",
    answer:
      "It is completely free and needs no account or download. It works on phones, tablets and desktop browsers, with touch, mouse and keyboard controls.",
  },
];

export default function HomePage() {
  return (
    <>
      <DailyGame />
      <SeoContent
        heading="Play Genius Square online, free"
        faqs={faqs}
        jsonLd={[videoGameJsonLd]}
      >
        <p>
          Blocker Rush is the free way to play Genius Square online: a quick
          daily logic puzzle in your browser, with online multiplayer. Each board is a 6×6 grid with seven blocked squares. Your goal
          is to fill every other square using all nine pieces, with no gaps and
          no overlaps. If you have played The Genius Square, you already know
          the idea. Here you get a fresh board every day and a streak to keep alive.
        </p>
        <h3>How to play</h3>
        <ol>
          <li>Pick a piece from the tray, then tap or drag it onto the board.</li>
          <li>Rotate and flip pieces to make them fit around the blockers.</li>
          <li>Tap a placed piece in the tray to take it back.</li>
          <li>Place all nine pieces to solve the puzzle.</li>
        </ol>
        <p>
          Want more after today&apos;s board? Practice with unlimited puzzles in
          casual mode, or play Genius Square online multiplayer: race friends
          or other players in real time on the same board.
        </p>
        <figure style={{ maxWidth: 320, margin: "1.5rem auto", textAlign: "center" }}>
          <video
            controls
            playsInline
            preload="none"
            width={720}
            height={720}
            style={{ display: "block", width: "100%", height: "auto", borderRadius: 12 }}
            aria-label="Blocker Rush: watch how it works"
            poster={withBasePath("/promo.webp")}
          >
            <source src={withBasePath("/promo.mp4")} type="video/mp4" />
          </video>
          <figcaption style={{ marginTop: "0.5rem" }}>Watch how it works</figcaption>
        </figure>
      </SeoContent>
    </>
  );
}
