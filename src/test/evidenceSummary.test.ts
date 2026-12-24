import { describe, expect, it } from "vitest";
import { buildEvidenceSummary } from "../lib/evidenceSummary";
import type { RentCheckResult } from "../types/rentCheckResult";

describe("evidence summary", () => {
  it("summarises ONS-only results without inventing live context", () => {
    const summary = buildEvidenceSummary(buildResult());

    expect(summary.onsStatus).toBe("Well above official area benchmark");
    expect(summary.pmiStatus).toBe("ONS benchmark only");
    expect(summary.recommendedAction).toMatch(/ONS benchmark as the main result/i);
  });

  it("summarises PMI live evidence as context only", () => {
    const summary = buildEvidenceSummary(
      buildResult({
        liveEvidence: {
          evidenceKind: "licensed-live",
          provider: "property-market-intel",
          searchedAt: "2026-05-30T00:00:00Z",
          searchAreaDescription: "SW12 postcode district",
          totalCount: 2,
          displayedCount: 2,
          medianMonthly: 2500,
          minimumMonthly: 2400,
          maximumMonthly: 2600,
          listings: [
            liveListing("one", 2400, "2026-05-01"),
            liveListing("two", 2600, "2026-05-02")
          ],
          warnings: []
        },
        evidenceMode: "official-with-pmi-live"
      })
    );

    expect(summary.onsStatus).toBe("Well above official area benchmark");
    expect(summary.pmiStatus).toBe("Limited PMI context; median sits near your rent.");
    expect(summary.recommendedAction).toMatch(/compare PMI listings/i);
  });

  it("summarises PMI failure without showing live evidence as successful", () => {
    const summary = buildEvidenceSummary(
      buildResult({
        evidenceMode: "official-with-pmi-warning",
        warnings: ["Property Market Intel rejected the API key."]
      })
    );

    expect(summary.pmiStatus).toBe(
      "Current PMI live listings unavailable. Recent rented records are a separate optional check."
    );
  });

  it("summarises deeper comparable evidence without changing ONS status", () => {
    const summary = buildEvidenceSummary(
      buildResult({
        deeperComparableEvidence: {
          evidenceKind: "licensed-comparables",
          recordKind: "historical-rented-records",
          provider: "property-market-intel",
          searchedAt: "2026-05-30T00:00:00Z",
          searchAreaDescription: "SW12 8 postcode sector",
          dateWindowStart: "2025-05-30",
          dateWindowEnd: "2026-05-30",
          totalCount: 1,
          displayedCount: 1,
          medianMonthly: 2300,
          minimumMonthly: 2300,
          maximumMonthly: 2300,
          comparables: [
            {
              id: "pmi-comparable-1",
              sourceName: "Property Market Intel",
              sourceType: "licensed-dataset",
              observedAt: "2026-05-30T00:00:00Z",
              postcodeSector: "SW12 8",
              rentAmount: 2300,
              rentPeriod: "month",
              rentMonthly: 2300
            }
          ],
          warnings: []
        }
      })
    );

    expect(summary.onsStatus).toBe("Well above official area benchmark");
    expect(summary.deeperStatus).toBe(
      "Recent PMI rented records available; Limited recent record context. A small sample, broad range or missing dates means you should not lean on this alone."
    );
  });

  it("summarises material disagreement between PMI evidence layers", () => {
    const summary = buildEvidenceSummary(
      buildResult({
        evidenceMode: "official-with-pmi-live",
        liveEvidence: {
          evidenceKind: "licensed-live",
          provider: "property-market-intel",
          searchedAt: "2026-05-30T00:00:00Z",
          searchAreaDescription: "M1 postcode district",
          totalCount: 10,
          displayedCount: 10,
          medianMonthly: 1202.5,
          minimumMonthly: 565,
          maximumMonthly: 1495,
          listings: [
            liveListing("one", 565, "2026-05-01"),
            liveListing("two", 1000, "2026-05-02"),
            liveListing("three", 1100, "2026-05-03"),
            liveListing("four", 1200, "2026-05-04"),
            liveListing("five", 1200, "2026-05-05"),
            liveListing("six", 1205, "2026-05-06"),
            liveListing("seven", 1300, "2026-05-07"),
            liveListing("eight", 1400, "2026-05-08"),
            liveListing("nine", 1450, "2026-05-09"),
            liveListing("ten", 1495, "2026-05-10")
          ],
          warnings: []
        },
        deeperComparableEvidence: {
          evidenceKind: "licensed-comparables",
          recordKind: "historical-rented-records",
          provider: "property-market-intel",
          searchedAt: "2026-05-30T00:00:00Z",
          searchAreaDescription: "M1 1 postcode sector",
          dateWindowStart: "2025-05-30",
          dateWindowEnd: "2026-05-30",
          totalCount: 10,
          displayedCount: 10,
          medianMonthly: 895,
          minimumMonthly: 797,
          maximumMonthly: 1150,
          comparables: [
            comparable("one", 797),
            comparable("two", 820),
            comparable("three", 850),
            comparable("four", 880),
            comparable("five", 890),
            comparable("six", 900),
            comparable("seven", 950),
            comparable("eight", 1000),
            comparable("nine", 1100),
            comparable("ten", 1150)
          ],
          warnings: []
        }
      })
    );

    expect(summary.deeperStatus).toBe(
      "Live listings and recent rented records point to different rent levels. Treat PMI as context only."
    );
  });
});

function buildResult(overrides: Partial<RentCheckResult> = {}): RentCheckResult {
  return {
    input: {
      postcode: "SW12 8AA",
      localAuthorityCode: "E09000022",
      rentAmount: 2450,
      rentPeriod: "month",
      propertyType: "flat",
      bedrooms: 2,
      bathrooms: 1,
      furnished: "unknown",
      billsIncluded: "unknown",
      condition: "unknown",
      tenancyContext: "current-rent-only"
    },
    officialBenchmarkComparison: {
      benchmark: {
        areaCode: "E09000022",
        areaName: "Lambeth",
        regionOrCountryName: "London",
        period: "2026-04",
        monthlyRentAll: 1750,
        monthlyRentOneBed: 1600,
        monthlyRentTwoBed: 2050,
        monthlyRentThreeBed: 2550,
        monthlyRentFourOrMoreBed: 3200,
        monthlyRentFlatMaisonette: 1900
      },
      selection: {
        field: "monthlyRentTwoBed",
        label: "two bedrooms",
        monthlyRent: 2050
      },
      userRentMonthly: 2450,
      differenceMonthly: 400,
      percentageDifference: 19.5,
      status: "substantially_above_benchmark"
    },
    warnings: [],
    evidenceMode: "official-only",
    ...overrides
  };
}

function liveListing(id: string, rentMonthly: number, listedDate: string) {
  return {
    id,
    sourceName: "Property Market Intel" as const,
    sourceType: "licensed-dataset" as const,
    observedAt: "2026-05-30T00:00:00Z",
    postcodeSector: "SW12 8",
    rentAmount: rentMonthly,
    rentPeriod: "month" as const,
    rentMonthly,
    bedrooms: 2,
    propertyType: "flat" as const,
    listedDate
  };
}

function comparable(id: string, rentMonthly: number) {
  return {
    id,
    sourceName: "Property Market Intel" as const,
    sourceType: "licensed-dataset" as const,
    observedAt: "2026-05-30T00:00:00Z",
    postcodeSector: "M1 1",
    rentAmount: rentMonthly,
    rentPeriod: "month" as const,
    rentMonthly,
    bedrooms: 1,
    propertyType: "flat" as const,
    evidenceDate: "2026-05-01"
  };
}
