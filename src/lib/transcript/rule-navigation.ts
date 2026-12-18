import type { DefinitionKind } from "./project-models";

export function ruleSetupPath(kind: DefinitionKind): "/dictionary" | "/rules" {
  return kind === "preserve_terms" || kind === "review_dictionary"
    ? "/dictionary"
    : "/rules";
}
