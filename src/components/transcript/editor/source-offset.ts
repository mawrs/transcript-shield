export function sourceOffsetForBoundary(
  node: Node,
  offset: number,
  edge: "start" | "end",
): number | null {
  const element = node instanceof Element ? node : node.parentElement;
  const sourceElement = element?.closest<HTMLElement>("[data-source-start]");
  if (!sourceElement) return null;

  const sourceStart = Number(sourceElement.dataset.sourceStart);
  const sourceEnd = Number(sourceElement.dataset.sourceEnd);
  if (!Number.isFinite(sourceStart) || !Number.isFinite(sourceEnd)) return null;
  if (sourceElement.dataset.sourceDirect !== "true") {
    return edge === "start" ? sourceStart : sourceEnd;
  }

  const prefix = document.createRange();
  prefix.selectNodeContents(sourceElement);
  prefix.setEnd(node, offset);
  const localOffset = Math.min(
    prefix.toString().length,
    sourceEnd - sourceStart,
  );
  return sourceStart + localOffset;
}
