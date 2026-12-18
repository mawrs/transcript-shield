import assert from "node:assert/strict";
import { test } from "node:test";
import type { RedactionSpan } from "./types";

const detectModule = "./detect.ts";
const {
  classifyPiiKind,
  detectedHardPiiCount,
  detectFromTextContent,
  piiPlaceholder,
  resolvePiiKind,
  safePiiReplacement,
  scrubDetectedPii,
} = await import(detectModule);

function detected(type: string, content: string): RedactionSpan[] {
  const spans = detectFromTextContent(content, []) as RedactionSpan[];
  return spans.filter((span) => span.type === type);
}

test("does not detect filler words or hedges during the local pass", () => {
  const spans = detectFromTextContent(
    "Um, I think this is maybe useful. I always check and, like, ask.",
    [],
  ) as RedactionSpan[];

  assert.equal(
    spans.some((span) => span.type === "filler" || span.type === "meaning"),
    false,
  );
});

test("detects likely person names and trims sentence-leading discourse", () => {
  const spans = detected("pii", "Thanks Marcus Chen. I spoke with Dana Ruiz.");
  const names = spans.filter((span) => span.kind === "name");

  assert.deepEqual(
    names.map((span) => span.original),
    ["Marcus Chen", "Dana Ruiz"],
  );
});

test("keeps greetings out of two-word name matches", () => {
  const content = "Hi John, thanks. Hey Priya Patel, welcome.";
  const names = detected("pii", content).filter((span) => span.kind === "name");

  assert.deepEqual(
    names.map((span) => span.original),
    ["John", "Priya Patel"],
  );
  assert.equal(
    scrubDetectedPii("Hi John, thanks."),
    "Hi [name], thanks.",
  );
});

test("does not redact common title-case phrases or organization names as people", () => {
  const spans = detected(
    "pii",
    "The Product Design team met Clearwater Finance through Google Meet in the United States.",
  );

  assert.deepEqual(
    spans.filter((span) => span.kind === "name"),
    [],
  );
});

test("still detects deterministic PII while rejecting invalid cards", () => {
  const spans = detected(
    "pii",
    "Email ada@example.com, call 415-555-2671, IP 10.0.4.88, card 4242 4242 4242 4242, not 1234 5678 9012 3456.",
  );

  assert.deepEqual(
    spans.map((span) => span.kind),
    ["email", "phone", "credit_card", "ip"],
  );
});

test("detects conservative numbered street addresses", () => {
  const addresses = detected(
    "pii",
    "Use 123 Main St., 1600 Pennsylvania Avenue NW, or 45 West 21st Street, Apt 5B.",
  ).filter((span) => span.kind === "address");

  assert.deepEqual(
    addresses.map((span) => span.original),
    [
      "123 Main St.",
      "1600 Pennsylvania Avenue NW",
      "45 West 21st Street, Apt 5B",
    ],
  );
});

test("does not treat bare numbers, suffixes, or dates as street addresses", () => {
  const addresses = detected(
    "pii",
    "Road has 123 participants. We ran 12 road tests on 2026-09-12 and counted 123 participants while we ran 12 road tests.",
  ).filter((span) => span.kind === "address");

  assert.deepEqual(addresses, []);
});

test("classifies the fixed local taxonomy as hard PII", () => {
  assert.equal(classifyPiiKind("name"), "hard");
  assert.equal(classifyPiiKind("email"), "hard");
  assert.equal(classifyPiiKind("phone"), "hard");
  assert.equal(classifyPiiKind("ssn"), "hard");
  assert.equal(classifyPiiKind("tax_id"), "hard");
  assert.equal(classifyPiiKind("credit_card"), "hard");
  assert.equal(classifyPiiKind("ip"), "hard");
  assert.equal(classifyPiiKind("mac_address"), "hard");
  assert.equal(classifyPiiKind("username"), "hard");
  assert.equal(classifyPiiKind("address"), "hard");
  assert.equal(classifyPiiKind("bank_account"), "hard");
  assert.equal(classifyPiiKind("account_number"), "hard");
  assert.equal(classifyPiiKind("passport"), "hard");
  assert.equal(classifyPiiKind("drivers_license"), "hard");
  assert.equal(classifyPiiKind("date_of_birth"), "hard");
  assert.equal(classifyPiiKind("healthcare_number"), "hard");
  assert.equal(classifyPiiKind("medical_record_number"), "hard");
  assert.equal(classifyPiiKind("vehicle_id"), "hard");
  assert.equal(classifyPiiKind("precise_location"), "hard");
  assert.equal(classifyPiiKind("other", "10.0.4.88"), "hard");
  assert.equal(classifyPiiKind("other", "123 Main Street"), "hard");
  assert.equal(resolvePiiKind("other", "123 Main Street"), "address");
  assert.equal(piiPlaceholder("address"), "[address]");
  assert.equal(classifyPiiKind("sensitive"), "possible");
  assert.equal(classifyPiiKind("other"), "possible");
});

test("detects expanded hard-PII categories conservatively", () => {
  const spans = detected(
    "pii",
    "TIN: 12-3456789, MRN: ZX-554433, device AA:BB:CC:DD:EE:FF, username: river_42, VIN 1HGCM82633A004352, latitude 37.7749, longitude -122.4194.",
  );
  const kinds = spans.map((span) => span.kind);

  for (const kind of [
    "tax_id",
    "medical_record_number",
    "mac_address",
    "username",
    "vehicle_id",
    "precise_location",
  ] as const) {
    assert.equal(kinds.includes(kind), true, kind);
  }
});

test("does not promote unlabeled lookalikes into expanded PII categories", () => {
  const spans = detected(
    "pii",
    "Reference 123456789, code ZX-554433, device GG:BB:CC:DD:EE:FF, river_42, and coordinates 37.7749 -122.4194.",
  );
  const expandedKinds = new Set([
    "tax_id",
    "medical_record_number",
    "mac_address",
    "username",
    "vehicle_id",
    "precise_location",
  ]);

  assert.equal(
    spans.some((span) => expandedKinds.has(span.kind ?? "")),
    false,
  );
});

test("detects labelled deterministic credentials", () => {
  const spans = detected(
    "pii",
    "Bank account number: 123456789, account # ZX-998877, passport no AB123456, driver's license D1234567, DOB: 04/15/1980, healthcare member ID HC-445566.",
  );

  assert.deepEqual(
    spans.map((span) => span.kind),
    [
      "bank_account",
      "account_number",
      "passport",
      "drivers_license",
      "date_of_birth",
      "healthcare_number",
    ],
  );
  assert.equal(
    detectedHardPiiCount(spans.map((span) => span.original).join(" ")),
    6,
  );
});

test("hard PII ignores arbitrary replacement text", () => {
  assert.equal(
    safePiiReplacement("passport", "AB123456", "still-secret@example.com"),
    "[passport]",
  );
  assert.equal(
    safePiiReplacement("name", "Jordan Smith", "[participant]"),
    "[name]",
  );
});
