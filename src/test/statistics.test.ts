import { describe, expect, it } from "vitest";
import { median } from "../lib/statistics";

describe("statistics", () => {
  it("calculates odd and even medians without reordering the input", () => {
    const values = [2200, 1850, 2050, 1950, 2125];
    expect(median(values)).toBe(2050);
    expect(median([2400, 2000])).toBe(2200);
    expect(values).toEqual([2200, 1850, 2050, 1950, 2125]);
  });

  it("returns undefined for empty data", () => {
    expect(median([])).toBeUndefined();
  });
});
