import type { PiiCategoryId, PiiKind, ShieldTurn } from "./types";

export type PiiCategoryDefinition = {
  id: PiiCategoryId;
  label: string;
  kinds: readonly PiiKind[];
};

export const PII_CATEGORIES: readonly PiiCategoryDefinition[] = [
  { id: "names", label: "Names", kinds: ["name"] },
  { id: "emails", label: "Email addresses", kinds: ["email"] },
  { id: "phones", label: "Phone numbers", kinds: ["phone"] },
  { id: "addresses", label: "Addresses", kinds: ["address"] },
  { id: "birth_dates", label: "Dates of birth", kinds: ["date_of_birth"] },
  {
    id: "government_ids",
    label: "Government IDs",
    kinds: ["ssn", "tax_id", "passport", "drivers_license"],
  },
  {
    id: "financial",
    label: "Financial details",
    kinds: ["credit_card", "bank_account", "account_number"],
  },
  {
    id: "healthcare",
    label: "Healthcare IDs",
    kinds: ["healthcare_number", "medical_record_number"],
  },
  {
    id: "online_identifiers",
    label: "Online and device identifiers",
    kinds: ["ip", "mac_address", "username"],
  },
  {
    id: "vehicle_identifiers",
    label: "Vehicle identifiers",
    kinds: ["vehicle_id"],
  },
  {
    id: "precise_locations",
    label: "Precise locations",
    kinds: ["precise_location"],
  },
] as const;

const CATEGORY_BY_KIND = new Map<PiiKind, PiiCategoryId>(
  PII_CATEGORIES.flatMap((category) =>
    category.kinds.map((kind) => [kind, category.id] as const),
  ),
);

export function piiCategoryForKind(kind: PiiKind): PiiCategoryId | undefined {
  return CATEGORY_BY_KIND.get(kind);
}

export function defaultPiiCategoryProtection(): Record<PiiCategoryId, boolean> {
  return Object.fromEntries(
    PII_CATEGORIES.map((category) => [category.id, true]),
  ) as Record<PiiCategoryId, boolean>;
}

export function resolvePiiCategoryProtection(
  preferences?: Partial<Record<PiiCategoryId, boolean>>,
): Record<PiiCategoryId, boolean> {
  return {
    ...defaultPiiCategoryProtection(),
    ...preferences,
  };
}

export function piiCategoryCounts(
  turns: ShieldTurn[],
): Record<PiiCategoryId, number> {
  const counts = Object.fromEntries(
    PII_CATEGORIES.map((category) => [category.id, 0]),
  ) as Record<PiiCategoryId, number>;
  for (const turn of turns) {
    for (const segment of turn.segs) {
      if (segment.t !== "pii") continue;
      const category = piiCategoryForKind(segment.kind);
      if (category) counts[category] += 1;
    }
  }
  return counts;
}

export function setPiiCategoryProtection(
  turns: ShieldTurn[],
  current: Record<string, boolean>,
  categoryId: PiiCategoryId,
  protectedValue: boolean,
): Record<string, boolean> {
  const next = { ...current };
  for (const turn of turns) {
    for (const segment of turn.segs) {
      if (
        segment.t === "pii" &&
        piiCategoryForKind(segment.kind) === categoryId
      ) {
        next[segment.id] = protectedValue;
      }
    }
  }
  return next;
}

export function protectAllPiiCategories(
  turns: ShieldTurn[],
  current: Record<string, boolean>,
): Record<string, boolean> {
  let next = current;
  for (const category of PII_CATEGORIES) {
    next = setPiiCategoryProtection(turns, next, category.id, true);
  }
  return next;
}
