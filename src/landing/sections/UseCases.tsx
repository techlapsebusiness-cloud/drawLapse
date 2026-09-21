import { Reveal } from "../reveal";

const CASES = [
  {
    title: "Engineers and architects",
    body: "System maps that show traffic, not just boxes — then a video replay for the design doc or RFC.",
  },
  {
    title: "Talks and teaching",
    body: "Play the live diagram in the room. Laser for emphasis. Export a looping MP4 for slides.",
  },
  {
    title: "Product and engineering teams",
    body: "Whiteboard a flow, hit play so the room sees data move, drop the replay in Slack or Notion.",
  },
  {
    title: "Stylus and tablet",
    body: "Pressure-aware ink, pencil tilt, two-finger undo. Then play the diagram and export the loop.",
  },
] as const;

export function UseCases() {
  return (
    <section className="section" id="use">
      <div className="wrap">
        <p className="kicker">Who it is for</p>
        <h2>What you can do with it.</h2>
        <Reveal className="grid cases">
          {CASES.map((item) => (
            <article key={item.title} className="caseCard">
              <span className="caseDot" aria-hidden="true" />
              <strong>{item.title}</strong>
              <span>{item.body}</span>
            </article>
          ))}
        </Reveal>
      </div>
    </section>
  );
}
