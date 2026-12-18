/** Default display labels: Speaker A, B, C, … */
export function speakerLetterLabel(index: number): string {
  if (index < 26) return `Speaker ${String.fromCharCode(65 + index)}`;
  return `Speaker ${index + 1}`;
}
