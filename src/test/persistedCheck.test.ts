import { describe, expect, it, vi } from "vitest";
import {
  clearStoredCheck,
  readStoredCheck,
  writeStoredCheck
} from "../lib/persistedCheck";
import type {
  OfficialBenchmarkComparison,
  OfficialRentBenchmark
} from "../types/officialRentBenchmark";
import type { RentSearchInput } from "../types/rent";

const storageKey = "market-rent-check-last-check";
const sourceSha256 = "a".repeat(64);
const nextSource = "b".repeat(64);

const input: RentSearchInput = {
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
  tenancyContext: "informal-proposed-increase"
};

const benchmark: OfficialRentBenchmark = {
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
};

const dataset = { sourceSha256, benchmarks: [benchmark] };
const updated = { ...dataset, sourceSha256: nextSource };

const comparison: OfficialBenchmarkComparison = {
  benchmark,
  selection: {
    field: "monthlyRentTwoBed",
    label: "two bedrooms",
    monthlyRent: 2050
  },
  userRentMonthly: 2450,
  differenceMonthly: 400,
  percentageDifference: 19.5,
  status: "above_benchmark"
};

describe("persisted check", () => {
  it("round-trips a completed benchmark check", () => {
    writeStoredCheck(
      input,
      {},
      sourceSha256
    );

    const storedCheck = readStoredCheck(dataset);

    if (!storedCheck || !("officialBenchmarkComparison" in storedCheck)) {
      throw new Error("Expected a completed check");
    }
    expect(storedCheck.version).toBe(7);
    expect(storedCheck?.officialBenchmarkComparison.userRentMonthly).toBe(2450);
    expect(storedCheck?.evidenceMode).toBe("official-only");
    expect(storedCheck?.sourceSha256).toBe(sourceSha256);
  });

  it("recomputes the exact bedroom benchmark and rejects injected comparisons", () => {
    writeStoredCheck(input, {}, sourceSha256);
    const saved = JSON.parse(localStorage.getItem(storageKey)!);
    expect(saved).not.toHaveProperty("officialBenchmarkComparison");
    saved.input.bedrooms = 3;
    localStorage.setItem(storageKey, JSON.stringify(saved));
    expect(readStoredCheck(dataset)).toMatchObject({
      officialBenchmarkComparison: { selection: { field: "monthlyRentThreeBed", monthlyRent: 2550 } }
    });
    saved.officialBenchmarkComparison = { selection: { field: "monthlyRentAll" } };
    localStorage.setItem(storageKey, JSON.stringify(saved));
    expect(readStoredCheck(dataset)).toBeNull();
  });

  it("clears malformed stored checks instead of restoring them", () => {
    window.localStorage.setItem(
      "market-rent-check-last-check",
      JSON.stringify({
        version: 3,
        input,
        officialBenchmarkComparison: {
          ...comparison,
          selection: { ...comparison.selection, monthlyRent: 0 }
        },
        sourceSha256,
        savedAt: "2026-05-29T00:00:00Z"
      })
    );

    expect(readStoredCheck(dataset)).toBeNull();
    expect(window.localStorage.getItem("market-rent-check-last-check")).toBeNull();
  });

  it("clears incompatible versions without restoring them", () => {
    for (const version of [1, 2, 3, 4, 5, 6, 8]) {
      window.localStorage.setItem(
        "market-rent-check-last-check",
        JSON.stringify({
          version,
          input,
          result: {},
          savedAt: "2026-05-29T00:00:00Z"
        })
      );

      expect(readStoredCheck(dataset)).toBeNull();
      expect(window.localStorage.getItem("market-rent-check-last-check")).toBeNull();
    }
  });

  it("round-trips redacted deeper comparable evidence", () => {
    writeStoredCheck(
      input,
      {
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
              rentMonthly: 2300,
              bedrooms: 2,
              propertyType: "flat",
              evidenceDate: "2026-04-01",
              distanceMeters: 120
            }
          ],
          warnings: ["Context only."]
        }
      },
      sourceSha256,
      { records: true }
    );

    const storedCheck = readStoredCheck(dataset);

    if (!storedCheck || !("officialBenchmarkComparison" in storedCheck)) {
      throw new Error("Expected a completed check");
    }
    expect(storedCheck.deeperComparableEvidence?.displayedCount).toBe(1);
    expect(JSON.stringify(storedCheck)).not.toContain("Hidden Address");
    expect(JSON.stringify(storedCheck)).not.toContain("uprn");
    const saved = localStorage.getItem(storageKey)!;
    for (const change of [{ medianMonthly: 0 }, { medianMonthly: null }, { minimumMonthly: 1 },
      { dateWindowStart: "not-a-date" }, { displayedCount: 0 }]) {
      const damaged = JSON.parse(saved);
      Object.assign(damaged.deeperComparableEvidence, change);
      localStorage.setItem(storageKey, JSON.stringify(damaged));
      expect(readStoredCheck(dataset)).toBeNull();
    }
    const unapproved = JSON.parse(saved);
    delete unapproved.pmiStorageConsent;
    localStorage.setItem(storageKey, JSON.stringify(unapproved));
    expect(readStoredCheck(dataset)).toBeNull();
    expect(localStorage.getItem(storageKey)).toBeNull();
    localStorage.setItem(storageKey, saved);
    expect(readStoredCheck(dataset)).toHaveProperty("deeperComparableEvidence");
    expect(readStoredCheck(updated)).toEqual({ version: 7, kind: "inputs-only", input });
    expect(JSON.parse(localStorage.getItem(storageKey)!)).toEqual({
      version: 7, kind: "inputs-only", input
    });
  });

  it("retains only form details across updates until cleared or replaced", () => {
    const details: RentSearchInput = {
      ...input,
      tenancyContext: "formal-form-4a-section-13",
      currentRentBeforeIncrease: 2050,
      noticeReceivedAt: "2026-06-01",
      proposedIncreaseStartsAt: "2026-08-01",
      noticeSaysForm4A: true,
      noticeSaysSection13: false,
      furnished: "part-furnished",
      condition: "good",
      bathrooms: 2,
      billsIncluded: false
    };
    writeStoredCheck(
      details,
      {},
      sourceSha256
    );

    const retained = { version: 7, kind: "inputs-only", input: details };
    expect(readStoredCheck(updated)).toEqual(retained);
    expect(JSON.parse(localStorage.getItem(storageKey)!)).toEqual(retained);
    expect(readStoredCheck(updated)).toEqual(retained);
    expect(readStoredCheck(dataset)).toEqual(retained);
    clearStoredCheck();
    expect(localStorage.getItem(storageKey)).toBeNull();
    expect(readStoredCheck(updated)).toBeNull();
  });

  it("rejects malformed inputs in completed and retained checks", () => {
    writeStoredCheck(input, {}, sourceSha256);
    const completed = JSON.parse(localStorage.getItem(storageKey)!);
    for (const change of [
      { postcode: "invalid" }, { postcode: "CF10 1EP" }, { localAuthorityCode: "" },
      { rentAmount: -1 }, { rentAmount: null }, { rentPeriod: "fortnight" },
      { bedrooms: 0 }, { bedrooms: 1.5 }, { bathrooms: undefined }, { furnished: undefined }, { bathrooms: 11 }, { billsIncluded: "yes" },
      { furnished: [] }, { propertyType: "invalid" }, { condition: {} },
      { currentRentBeforeIncrease: 3000 }, { noticeSaysSection13: "true" },
      { noticeReceivedAt: "2026-02-30" }, { apiKey: "unexpected" }
    ]) {
      for (const base of [completed, { version: 7, kind: "inputs-only" }]) {
        localStorage.setItem(storageKey, JSON.stringify({ ...base, input: { ...input, ...change } }));
        expect(readStoredCheck(updated)).toBeNull();
        expect(localStorage.getItem(storageKey)).toBeNull();
      }
    }
  });

  it("discards invalid JSON, broken comparisons and mixed input/result states", () => {
    writeStoredCheck(input, {}, sourceSha256);
    const completed = JSON.parse(localStorage.getItem(storageKey)!);
    for (const value of [
      "", "{", "null", "[]", JSON.stringify({ ...completed, sourceSha256: "" }),
      JSON.stringify({ ...completed, kind: "inputs-only" }),
      JSON.stringify({ ...completed, officialBenchmarkComparison: {} }),
      JSON.stringify({ ...completed, liveEvidence: {} }),
      JSON.stringify({ version: 7, kind: "inputs-only", input, warnings: [] })
    ]) {
      localStorage.setItem(storageKey, value);
      expect(readStoredCheck(updated)).toBeNull();
      expect(localStorage.getItem(storageKey)).toBeNull();
    }
  });

  it("does not restore stale evidence when storage fails", () => {
    writeStoredCheck(input, {}, sourceSha256);
    const write = vi.spyOn(localStorage, "setItem").mockImplementationOnce(() => {
      throw new Error("Quota exceeded");
    });
    try {
      expect(readStoredCheck(updated)).toEqual({ version: 7, kind: "inputs-only", input });
      expect(localStorage.getItem(storageKey)).toBeNull();
    } finally {
      write.mockRestore();
    }
    const read = vi.spyOn(localStorage, "getItem").mockImplementationOnce(() => {
      throw new Error("Storage unavailable");
    });
    try {
      expect(readStoredCheck(updated)).toBeNull();
    } finally {
      read.mockRestore();
    }
  });

  it("clears only the saved check and leaves the PMI key alone", () => {
    writeStoredCheck(
      input,
      {},
      sourceSha256
    );
    window.localStorage.setItem("market-rent-check-pmi-api-key", "pmi_live_test");

    clearStoredCheck();

    expect(window.localStorage.getItem("market-rent-check-last-check")).toBeNull();
    expect(window.localStorage.getItem("market-rent-check-pmi-api-key")).toBe(
      "pmi_live_test"
    );
  });
});
