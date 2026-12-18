import type { PiiKind, ShieldSpeaker, ShieldTurn } from "./types";

export const PLAYGROUND_DEMO_TITLE = "Clearwater · Fintech onboarding research";
export const PLAYGROUND_DEMO_DURATION = 120;

export const PLAYGROUND_DEMO_SPEAKERS: Record<string, ShieldSpeaker> = {
  S1: { label: "Speaker A", role: "Moderator" },
  S2: { label: "Speaker B", role: "Participant" },
};

export const PLAYGROUND_DEMO_TURNS: ShieldTurn[] = [
  {
    id: "u1",
    sp: "S1",
    start: 4,
    segs: [
      { t: "txt", v: "Thanks for hopping on. To start, " },
      { t: "fill", id: "f1", v: "um, " },
      { t: "txt", v: "could you tell me your name and what you do at " },
      {
        t: "term",
        id: "tm1",
        term: "Clearwater",
        heard: "clear water",
        v: "clear water",
      },
      { t: "txt", v: "?" },
    ],
  },
  {
    id: "u2",
    sp: "S2",
    start: 11,
    segs: [
      { t: "txt", v: "Yeah, of course. So, " },
      { t: "fill", id: "f2", v: "uh, " },
      { t: "txt", v: "I'm " },
      { t: "pii", id: "p1", kind: "name", v: "Marcus Chen" },
      { t: "txt", v: " and I, " },
      { t: "fill", id: "f3", v: "like, " },
      {
        t: "txt",
        v: "run product for our mobile banking app. You can reach me at ",
      },
      {
        t: "pii",
        id: "p2",
        kind: "email",
        v: "marcus.chen@clearwater.finance",
      },
      { t: "txt", v: " or, " },
      { t: "fill", id: "f4", v: "you know, " },
      { t: "txt", v: "my backup is " },
      {
        t: "pii",
        id: "p4",
        kind: "email",
        v: "mchen@clearwater.finance",
      },
      { t: "txt", v: " if anything comes up." },
    ],
  },
  {
    id: "u3",
    sp: "S1",
    start: 28,
    segs: [
      { t: "txt", v: "Perfect. And, " },
      { t: "fill", id: "f5", v: "like, " },
      {
        t: "txt",
        v: "walk me through what happens when a new customer tries to link a bank account, ",
      },
      { t: "fill", id: "f6", v: "you know, " },
      { t: "txt", v: "during onboarding?" },
    ],
  },
  {
    id: "u4",
    sp: "S2",
    start: 38,
    segs: [
      { t: "txt", v: "Honestly it's, " },
      { t: "fill", id: "f7", v: "um, " },
      { t: "meaning", id: "m1", v: "kind of" },
      {
        t: "txt",
        v: " brittle. We run KYC, then they hit account linking and just ",
      },
      { t: "meaning", id: "m2", v: "sort of" },
      { t: "txt", v: " bounce. Nobody, " },
      { t: "meaning", id: "m3", v: "I mean" },
      { t: "txt", v: ", nobody finishes if their bank isn't supported. " },
      { t: "meaning", id: "m4", v: "I think" },
      { t: "txt", v: " " },
      { t: "meaning", id: "m5", v: "maybe" },
      {
        t: "txt",
        v: " half of them bounce. Last week someone even pasted an IP, ",
      },
      { t: "fill", id: "f11", v: "uh, " },
      { t: "pii", id: "p5", kind: "ip", v: "10.0.4.88" },
      { t: "txt", v: ", into a support ticket." },
    ],
  },
  {
    id: "u5",
    sp: "S1",
    start: 56,
    segs: [
      { t: "txt", v: "Got it. Are you using something like " },
      { t: "term", id: "tm2", term: "Plaid", heard: "played", v: "played" },
      { t: "txt", v: " for that today?" },
    ],
  },
  {
    id: "u6",
    sp: "S2",
    start: 64,
    segs: [
      { t: "txt", v: "We use " },
      { t: "term", id: "tm3", term: "Plaid", heard: "played", v: "played" },
      { t: "txt", v: " for linking and " },
      { t: "term", id: "tm4", term: "Stripe", heard: "strip", v: "strip" },
      { t: "txt", v: " for payouts, but, " },
      { t: "fill", id: "f12", v: "uh, " },
      {
        t: "txt",
        v: "compliance reviews were eating our team alive. What got me about ",
      },
      {
        t: "term",
        id: "tm5",
        term: "Transcript",
        heard: "trans script",
        v: "trans script",
      },
      {
        t: "txt",
        v: " was that every finding links back to the recording, so I can, ",
      },
      { t: "fill", id: "f13", v: "you know, " },
      {
        t: "txt",
        v: "trust the audit trail. Our compliance lead sits at ",
      },
      {
        t: "pii",
        id: "p6",
        kind: "email",
        v: "dana.ruiz@clearwater.finance",
      },
      { t: "txt", v: " if you want a second perspective." },
    ],
  },
  {
    id: "u7",
    sp: "S2",
    start: 86,
    segs: [
      { t: "txt", v: "If you have follow-ups my cell is " },
      { t: "pii", id: "p3", kind: "phone", v: "415-555-0142" },
      { t: "txt", v: ", and, " },
      { t: "fill", id: "f14", v: "um, " },
      { t: "txt", v: "our office line is " },
      { t: "pii", id: "p7", kind: "phone", v: "415-555-0199" },
      {
        t: "txt",
        v: " — usually faster than email. For the sandbox we still have a test card, ",
      },
      { t: "fill", id: "f15", v: "er, " },
      { t: "pii", id: "p8", kind: "credit_card", v: "4111-1111-1111-1111" },
      { t: "txt", v: ", and an old demo SSN of " },
      { t: "pii", id: "p9", kind: "ssn", v: "078-05-1120" },
      { t: "txt", v: " floating around too, " },
      { t: "fill", id: "f16", v: "ah, " },
      { t: "txt", v: "which is embarrassing." },
    ],
  },
  {
    id: "u8",
    sp: "S1",
    start: 108,
    segs: [
      { t: "txt", v: "Amazing, that's, " },
      { t: "fill", id: "f17", v: "like, " },
      { t: "txt", v: "super helpful. Thank you." },
    ],
  },
];

export const PLAYGROUND_DEMO_DICTIONARY = [
  { id: "tm1", term: "Clearwater", heard: "clear water" },
  { id: "tm2", term: "Plaid", heard: "played" },
  { id: "tm3", term: "Plaid", heard: "played" },
  { id: "tm4", term: "Stripe", heard: "strip" },
  { id: "tm5", term: "Transcript", heard: "trans script" },
];

export const PII_LABELS: Record<PiiKind, string> = {
  name: "name",
  email: "email address",
  phone: "phone number",
  ssn: "ssn",
  tax_id: "tax ID",
  credit_card: "card number",
  bank_account: "bank account",
  account_number: "account number",
  passport: "passport number",
  drivers_license: "driver license",
  date_of_birth: "date of birth",
  healthcare_number: "healthcare number",
  medical_record_number: "medical record number",
  ip: "ip address",
  mac_address: "device address",
  username: "username",
  address: "street address",
  vehicle_id: "vehicle identifier",
  precise_location: "precise location",
  sensitive: "sensitive text",
  other: "redacted",
};
