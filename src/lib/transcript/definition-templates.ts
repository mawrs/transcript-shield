import type {
  DefinitionKind,
  DefinitionSeverity,
  DefinitionVerificationMode,
} from "./project-models";
import {
  PRESERVE_TERMS_DESCRIPTION,
  PRESERVE_TERMS_TITLE,
} from "./project-models.ts";

export type DefinitionTemplate = {
  id: string;
  kind: DefinitionKind;
  title: string;
  description: string;
  severity: DefinitionSeverity;
  verificationMode: DefinitionVerificationMode;
};

export const DEFINITION_TEMPLATES: DefinitionTemplate[] = [
  {
    id: "preserve_hedges",
    kind: "preserve_hedges",
    title: "Hedges are preserved",
    description:
      "Uncertainty markers spoken by the participant appear in the transcript rather than being resolved into a flat claim.",
    severity: "advisory",
    verificationMode: "text",
  },
  {
    id: "preserve_frequency",
    kind: "preserve_frequency",
    title: "Frequency language is preserved",
    description:
      "Words like “always,” “never,” “sometimes,” and “often” stay as spoken instead of being softened or dropped.",
    severity: "advisory",
    verificationMode: "text",
  },
  {
    id: "preserve_figures",
    kind: "preserve_figures",
    title: "Figures stay exact",
    description:
      "Numbers, dates, amounts, and quantities match what was said; they are not rounded, estimated, or silently corrected.",
    severity: "critical",
    verificationMode: "text",
  },
  {
    id: "preserve_terms",
    kind: "preserve_terms",
    title: PRESERVE_TERMS_TITLE,
    description: PRESERVE_TERMS_DESCRIPTION,
    severity: "advisory",
    verificationMode: "text",
  },
  {
    id: "review_dictionary",
    kind: "review_dictionary",
    title: "Dictionary changes are reviewed",
    description:
      "Auto replacements from the dictionary are visible and confirmed before they count as finished text.",
    severity: "advisory",
    verificationMode: "human",
  },
  {
    id: "speaker_attribution",
    kind: "speaker_attribution",
    title: "Speaker attribution holds",
    description:
      "Turns are assigned to the correct speaker across overlap, interruption, and rapid back-and-forth.",
    severity: "advisory",
    verificationMode: "media",
  },
];
