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
        <p>
          Practice in casual mode, tackle the daily puzzle or race friends on
          identical boards in multiplayer. The first player to fill the board wins the race.
        </p>
      </SeoContent>
    </main>
  );
}
