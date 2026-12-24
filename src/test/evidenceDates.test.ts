import { describe, expect, it } from "vitest";
import { formatEvidenceDate, parseEvidenceDate } from "../lib/evidenceDates";

describe("evidence dates", () => {
  it("formats ISO day-level dates and UTC search timestamps", () => {
    expect(formatEvidenceDate("2026-04-15")).toBe("15 Apr 2026");
    expect(formatEvidenceDate("2026-04-15T10:00:00Z")).toBe("15 Apr 2026");
  });

  it("formats month-level dates without inventing a visible day", () => {
    expect(formatEvidenceDate("2026-04")).toBe("Apr 2026");
    for (const invalid of ["Apr 2026", "2026-04-02junk", "15/04/2026", "2026-02-30", "2026-04-02T29:00:00Z"]) {
      expect(parseEvidenceDate(invalid)).toBeNull();
    }
  });

  it("treats missing or invalid dates as unknown", () => {
    expect(formatEvidenceDate(undefined)).toBe("Unknown");
    expect(formatEvidenceDate("not-a-date")).toBe("Unknown");
    expect(parseEvidenceDate("31/02/2026")).toBeNull();
  });
});
