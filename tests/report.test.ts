import { describe, expect, it } from "vitest";
import { buildReport, type ReportInput } from "@/lib/report";
import { generateReportPDF } from "@/lib/pdf";
import { buildSampleData } from "@/lib/sample";
import { DEFAULT_CLEARANCE, DEFAULT_PHASE, DEFAULT_PROFILE, DEFAULT_ROUTINE, defaultQuestions } from "@/lib/defaults";
import { addDays } from "@/lib/dates";
import { measurementsCSV, symptomsCSV } from "@/lib/backup";

const today = "2026-12-21";
const sample = buildSampleData(today);

function input(over: Partial<ReportInput> = {}): ReportInput {
  return {
    from: addDays(today, -6),
    to: today,
    includeSample: true,
    lang: "en",
    profile: DEFAULT_PROFILE,
    clearance: DEFAULT_CLEARANCE,
    phase: DEFAULT_PHASE,
    routine: DEFAULT_ROUTINE,
    symptoms: sample.symptoms,
    sessions: sample.sessions,
    measurements: sample.measurements,
    strength: [],
    questions: [
      ...defaultQuestions("en").map((q, i) => ({ ...q, id: i + 1 })),
      { id: 99, text: "TEST answered question", answered: true, answer: "TEST response", answeredBy: "TEST", answeredDate: today, order: 99 },
    ],
    ...over,
  };
}

describe("report", () => {
  it("flags sample data and excludes it when asked", () => {
    expect(buildReport(input()).containsSample).toBe(true);
    const r = buildReport(input({ includeSample: false }));
    expect(r.containsSample).toBe(false);
    expect(r.current.loggedDays ?? 0).toBe(0);
  });

  it("never states healing or approval that was not recorded", () => {
    const r = buildReport(input());
    const text = JSON.stringify(r.observations ?? []);
    expect(text).not.toMatch(/healed|approved for resistance|cleared for/i);
  });

  for (const lang of ["en", "fr"] as const) {
    it(`generates a multi-page PDF (${lang})`, () => {
      const doc = generateReportPDF(buildReport(input({ lang, from: addDays(today, -29) })));
      const bytes = doc.output("arraybuffer").byteLength;
      expect(bytes).toBeGreaterThan(10_000);
      expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(2);
    });
  }

  it("exports CSV with a header row and escaped fields", () => {
    const csv = symptomsCSV([{ ...sample.symptoms[0], comments: 'said "ouch", then rested' }]);
    const [head, row] = csv.split(/\r?\n/);
    expect(head).toContain("date");
    expect(row).toContain('"said ""ouch"", then rested"');
    expect(measurementsCSV(sample.measurements).split(/\r?\n/).length).toBeGreaterThan(sample.measurements.length);
  });
});
