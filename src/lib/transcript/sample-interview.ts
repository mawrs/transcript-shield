import {
  PLAYGROUND_DEMO_SPEAKERS,
  PLAYGROUND_DEMO_TITLE,
  PLAYGROUND_DEMO_TURNS,
} from "./playground-demo-data";

export function buildSampleInterviewFile(): File {
  const body = PLAYGROUND_DEMO_TURNS.map((turn) => {
    const speaker = PLAYGROUND_DEMO_SPEAKERS[turn.sp]?.label ?? turn.sp;
    return `${speaker}: ${turn.segs.map((seg) => seg.v).join("")}`;
  }).join("\n\n");
  return new File(
    [`${PLAYGROUND_DEMO_TITLE}\n\n${body}\n`],
    "sample-interview.txt",
    { type: "text/plain" },
  );
}
