import SeoContent from "../../components/SeoContent";
import { buildPageMetadata, pageUrl, PUBLISHER_NAME } from "../../lib/seo";

const title = "How to play Blocker Rush";
const description =
  "Fit nine pieces around seven blockers on a 6×6 board. Learn to rotate and flip pieces, spot awkward gaps and solve the daily puzzle.";

export const metadata = buildPageMetadata({
  title,
  absoluteTitle: true,
  description,
  path: "/how-to-play",
});

const faqs = [
  {
    question: "Can I turn a piece over?",
    answer: "Yes. Flip a piece to get its mirror image. Rotating alone won’t produce that shape for every piece.",
  },
  {
    question: "Does every board have a solution?",
    answer: "Yes. Every board has at least one solution. Saturday’s daily boards have just one to three.",
  },
  {
    question: "When does the daily puzzle change?",
    answer: "A new puzzle arrives at midnight in your local time zone. Earlier boards are available in the archive.",
  },
  {
    question: "Is this game affiliated with The Genius Square?",
    answer: "No. The Genius Square inspired the puzzle, and Blocker Rush adds a daily challenge and online races.",
  },
];

export default function RulesPage() {
  return (
    <main className="page">
      <h1>{title}</h1>
      <SeoContent
        heading="Fill all 29 open squares"
        faqs={faqs}
        jsonLd={[{
          "@context": "https://schema.org",
          "@type": "Article",
          headline: title,
          description,
          mainEntityOfPage: pageUrl("/how-to-play"),
          image: pageUrl("/og-image.jpg"),
          author: { "@type": "Organization", name: PUBLISHER_NAME },
        }]}
      >
        <p>
          Seven blockers stay fixed on a 6×6 board. The nine pieces cover exactly
          the remaining 29 squares. Each piece must fit inside the board without
          overlapping another piece or a blocker.
        </p>
        <p>
          Look for a square with just one open neighbour. A piece covering it
          needs an end that fits into that gap, or you can save the single
          square for it. Try placing the longest pieces while you have space.
        </p>
        <h3>The pieces</h3>
        <p>
          You get the same nine every time, and you have to use them all:
        </p>
        <ul>
          <li><strong>One square:</strong> the Dot.</li>
          <li><strong>Two squares:</strong> the Twin.</li>
          <li><strong>Three squares:</strong> the Line, and the Kite, which has a bend.</li>
          <li>
            <strong>Four squares:</strong> the Long Line, the Square, the Spire
            (an L), the Fork (a T) and the Shift (a zigzag).
          </li>
        </ul>
        <p>
          Add them up and you get 29. The board has 36 squares and the blockers
          take 7, which also leaves 29. That&apos;s why nothing is ever left
          over: one empty square means a piece is still in the tray.
        </p>
        <h3>Placing and moving pieces</h3>
        <ol>
          <li>Choose a piece from the tray.</li>
          <li>
            Turn it with Rotate, or the D and S keys. Mirror it with Flip, or
            the F key.
          </li>
          <li>Drag it onto the board, or tap where it should go.</li>
          <li>
            Changed your mind? Tap the placed piece in the tray and it comes
            back. You can do this as often as you like.
          </li>
        </ol>
        <p>
          There&apos;s no fixed order and no penalty for taking pieces back. Your
          result is the time you take. The puzzle ends the moment the ninth
          piece fits.
        </p>
        <h3>Example: reading a gap</h3>
        <p>
          Halfway through a board, you find three empty squares in a row, cut off
          from everything else. Two things can fill them. The Line fits exactly.
          So do the Twin and the Dot together. The Kite has three squares too,
          but its bend won&apos;t go in a straight gap.
        </p>
        <p>
          Now look at your tray. If the Line is already on the board and so is
          the Dot, that gap can&apos;t be filled, whatever you do elsewhere. Take
          something back now. Finding this out with six pieces down costs you one
          move. Finding it out with eight down costs you most of the board.
        </p>
        <h3>Three mistakes everyone makes</h3>
        <ul>
          <li>
            <strong>Spending the Dot early.</strong> It fits anywhere, so
            it&apos;s tempting. Keep it until you find a single square that nothing
            else can fill.
          </li>
          <li>
            <strong>Forgetting to flip.</strong> The Spire and the Shift each
            have a mirror image. If one almost fits, flip it before you give up
            on the spot.
          </li>
          <li>
            <strong>Filling the middle first.</strong> The middle can take
            nearly anything later. Corners and edges beside a blocker are fussy,
            so deal with them while you still have a choice of pieces.
          </li>
        </ul>
        <h3>Four levels</h3>
        <p>
          Boards are easy, medium, hard or insane, depending on how many
          different solutions they have. More solutions means more ways to be
          right. The daily puzzle starts easy on Sunday and gets harder through
          the week until Saturday.
        </p>
        <p>
          Practice in casual mode, tackle the daily puzzle or race friends on
          identical boards in multiplayer. The first player to fill the board wins the race.
        </p>
      </SeoContent>
    </main>
  );
}
