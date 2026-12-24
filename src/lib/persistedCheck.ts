import type {
  OfficialBenchmarkComparison,
  OfficialBenchmarkField,
  OfficialBenchmarkStatus,
  OfficialRentBenchmark
} from "../types/officialRentBenchmark";
import type {
  DeeperComparableEvidenceResult,
  LiveRentalEvidenceResult
} from "../types/liveEvidence";
import type { RentSearchInput } from "../types/rent";
import type { EvidenceMode } from "../types/rentCheckResult";
import { inputLimits, isValidOptionalDate } from "./inputHardening";
import { isSupportedEnglandPostcode } from "./postcode";

const storageKey = "market-rent-check-last-check";
const storageVersion = 6;
const tenancyContexts: Array<RentSearchInput["tenancyContext"]> = [
  "current-rent-only",
  "informal-proposed-increase",
  "formal-form-4a-section-13"
];
const benchmarkStatuses: OfficialBenchmarkStatus[] = [
  "below_benchmark",
  "near_benchmark",
  "above_benchmark",
  "substantially_above_benchmark"
];
const benchmarkFields: OfficialBenchmarkField[] = [
  "monthlyRentAll",
  "monthlyRentOneBed",
  "monthlyRentTwoBed",
  "monthlyRentThreeBed",
  "monthlyRentFourOrMoreBed",
  "monthlyRentFlatMaisonette"
];

type StoredCheck = {
  version: typeof storageVersion;
  input: RentSearchInput;
  officialBenchmarkComparison: OfficialBenchmarkComparison;
  liveEvidence?: LiveRentalEvidenceResult;
  deeperComparableEvidence?: DeeperComparableEvidenceResult;
  warnings: string[];
  evidenceMode: EvidenceMode;
  sourceSha256: string;
  savedAt: string;
};

type RetainedInputs = {
  version: typeof storageVersion;
  kind: "inputs-only";
  input: RentSearchInput;
};

type StoredCheckEvidence = Pick<
  StoredCheck,
  "liveEvidence" | "deeperComparableEvidence" | "warnings" | "evidenceMode"
>;

export function readStoredCheck(
  currentSourceSha256: string
): StoredCheck | RetainedInputs | null {
  const storage = getLocalStorage();
  if (!storage) return null;

  let storedValue: string | null;
  try {
    storedValue = storage.getItem(storageKey);
  } catch {
    return null;
  }
  if (storedValue === null) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(storedValue);
  } catch {
    clearStoredCheck();
    return null;
  }
  if (!isSavedState(parsed)) {
    clearStoredCheck();
    return null;
  }
  if ("kind" in parsed || parsed.sourceSha256 === currentSourceSha256) return parsed;

  // Replace the whole record so even a later rollback cannot revive old evidence.
  const retained: RetainedInputs = {
    version: storageVersion,
    kind: "inputs-only",
    input: parsed.input
  };
  try {
    storage.setItem(storageKey, JSON.stringify(retained));
  } catch {
    clearStoredCheck();
  }
  return retained;
}

export function writeStoredCheck(
  input: RentSearchInput,
  officialBenchmarkComparison: OfficialBenchmarkComparison,
  evidence: StoredCheckEvidence,
  sourceSha256: string
) {
  const storage = getLocalStorage();
  if (!storage) return;

  const storedCheck: StoredCheck = {
    version: storageVersion,
    input,
    officialBenchmarkComparison,
    liveEvidence: evidence.liveEvidence,
    deeperComparableEvidence: evidence.deeperComparableEvidence,
    warnings: evidence.warnings,
    evidenceMode: evidence.evidenceMode,
    sourceSha256,
    savedAt: new Date().toISOString()
  };

  try {
    storage.setItem(storageKey, JSON.stringify(storedCheck));
  } catch {
    // Private browsing or storage quotas can block persistence; the check still works.
  }
}

export function clearStoredCheck(): void {
  const storage = getLocalStorage();
  if (!storage) return;

  try {
    storage.removeItem(storageKey);
  } catch {
    // Clearing local refresh state must not block the active in-memory result.
  }
}

function isSavedState(candidate: unknown): candidate is StoredCheck | RetainedInputs {
  if (!candidate || typeof candidate !== "object") return false;
  const value = candidate as Partial<StoredCheck> & { kind?: unknown };
  if (value.version !== storageVersion || !isRentSearchInput(value.input)) return false;
  if ("kind" in value) {
    return value.kind === "inputs-only" && Object.keys(value).length === 3;
  }
  return (
    isOfficialBenchmarkComparison(value.officialBenchmarkComparison) &&
    value.input.localAuthorityCode === value.officialBenchmarkComparison.benchmark.areaCode &&
    (value.liveEvidence === undefined || isLiveEvidence(value.liveEvidence)) &&
    (value.deeperComparableEvidence === undefined ||
      isDeeperComparableEvidence(value.deeperComparableEvidence)) &&
    Array.isArray(value.warnings) &&
    value.warnings.every((warning) => typeof warning === "string") &&
    isEvidenceMode(value.evidenceMode) &&
    typeof value.sourceSha256 === "string" &&
    /^[a-f0-9]{64}$/i.test(value.sourceSha256) &&
    typeof value.savedAt === "string" &&
    Number.isFinite(Date.parse(value.savedAt))
  );
}

const formFields = new Set<string>([
  "postcode", "localAuthorityCode", "rentAmount", "currentRentBeforeIncrease",
  "rentPeriod", "propertyType", "bedrooms", "bathrooms", "furnished",
  "billsIncluded", "condition", "tenancyContext", "noticeReceivedAt",
  "proposedIncreaseStartsAt", "noticeSaysForm4A", "noticeSaysSection13"
] satisfies (keyof RentSearchInput)[]);

function isRentSearchInput(value: unknown): value is RentSearchInput {
  if (!value || typeof value !== "object") return false;

  const input = value as Partial<RentSearchInput>;
  return (
    Object.keys(input).every((key) => formFields.has(key)) &&
    typeof input.postcode === "string" &&
    input.postcode.length <= inputLimits.postcodeMaxLength &&
    isSupportedEnglandPostcode(input.postcode) &&
    typeof input.localAuthorityCode === "string" &&
    /^E0[6-9]\d{6}$/.test(input.localAuthorityCode) &&
    isFiniteNumber(input.rentAmount) &&
    input.rentAmount > 0 && input.rentAmount <= inputLimits.rentMax &&
    (input.currentRentBeforeIncrease === undefined ||
      (isFiniteNumber(input.currentRentBeforeIncrease) &&
        input.currentRentBeforeIncrease > 0 &&
        input.currentRentBeforeIncrease < input.rentAmount)) &&
    (input.rentPeriod === "week" || input.rentPeriod === "month" || input.rentPeriod === "year") &&
    input.propertyType !== undefined &&
    ["flat", "house", "studio", "room", "maisonette", "other", "unknown"].includes(input.propertyType) &&
    input.bedrooms !== undefined && Number.isInteger(input.bedrooms) &&
    input.bedrooms >= inputLimits.bedroomMin && input.bedrooms <= inputLimits.bedroomMax &&
    (input.bathrooms === undefined || (Number.isInteger(input.bathrooms) &&
      input.bathrooms >= inputLimits.bathroomMin && input.bathrooms <= inputLimits.bathroomMax)) &&
    (input.furnished === undefined ||
      ["furnished", "part-furnished", "unfurnished", "unknown"].includes(input.furnished)) &&
    (input.condition === undefined ||
      ["basic", "average", "good", "newly-renovated", "unknown"].includes(input.condition)) &&
    (input.billsIncluded === undefined || input.billsIncluded === "unknown" ||
      typeof input.billsIncluded === "boolean") &&
    input.tenancyContext !== undefined && tenancyContexts.includes(input.tenancyContext) &&
    isValidOptionalDate(input.noticeReceivedAt) &&
    isValidOptionalDate(input.proposedIncreaseStartsAt) &&
    (input.noticeSaysForm4A === undefined || typeof input.noticeSaysForm4A === "boolean") &&
    (input.noticeSaysSection13 === undefined || typeof input.noticeSaysSection13 === "boolean")
  );
}

function isOfficialBenchmarkComparison(
  value: unknown
): value is OfficialBenchmarkComparison {
  if (!value || typeof value !== "object") return false;

  const comparison = value as Partial<OfficialBenchmarkComparison>;
  return (
    isOfficialBenchmark(comparison.benchmark) &&
    isBenchmarkSelection(comparison.selection) &&
    isFiniteNumber(comparison.userRentMonthly) &&
    comparison.userRentMonthly > 0 &&
    isFiniteNumber(comparison.differenceMonthly) &&
    isFiniteNumber(comparison.percentageDifference) &&
    typeof comparison.status === "string" &&
    benchmarkStatuses.includes(comparison.status as OfficialBenchmarkStatus)
  );
}

function isOfficialBenchmark(value: unknown): value is OfficialRentBenchmark {
  if (!value || typeof value !== "object") return false;

  const benchmark = value as Partial<OfficialRentBenchmark>;
  return (
    typeof benchmark.areaCode === "string" &&
    benchmark.areaCode.trim() !== "" &&
    typeof benchmark.areaName === "string" &&
    benchmark.areaName.trim() !== "" &&
    typeof benchmark.regionOrCountryName === "string" &&
    benchmark.regionOrCountryName.trim() !== "" &&
    typeof benchmark.period === "string" &&
    benchmark.period.trim() !== "" &&
    benchmarkFields.every((field) => {
      const valueForField = benchmark[field];
      return isFiniteNumber(valueForField) && valueForField > 0;
    })
  );
}

function isBenchmarkSelection(
  value: unknown
): value is OfficialBenchmarkComparison["selection"] {
  if (!value || typeof value !== "object") return false;

  const selection = value as Partial<OfficialBenchmarkComparison["selection"]>;
  return (
    typeof selection.field === "string" &&
    benchmarkFields.includes(selection.field as OfficialBenchmarkField) &&
    typeof selection.label === "string" &&
    selection.label.trim() !== "" &&
    isFiniteNumber(selection.monthlyRent) &&
    selection.monthlyRent > 0
  );
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isEvidenceMode(value: unknown): value is EvidenceMode {
  return (
    value === "official-only" ||
    value === "official-with-pmi-live" ||
    value === "official-with-pmi-warning"
  );
}

function isLiveEvidence(value: unknown): value is LiveRentalEvidenceResult {
  if (!value || typeof value !== "object") return false;

  const evidence = value as Partial<LiveRentalEvidenceResult>;
  return (
    evidence.evidenceKind === "licensed-live" &&
    evidence.provider === "property-market-intel" &&
    typeof evidence.searchedAt === "string" &&
    typeof evidence.searchAreaDescription === "string" &&
    isFiniteNumber(evidence.totalCount) &&
    isFiniteNumber(evidence.displayedCount) &&
    Array.isArray(evidence.listings) &&
    evidence.listings.every((listing) => {
      if (!listing || typeof listing !== "object") return false;
      const row = listing as LiveRentalEvidenceResult["listings"][number];
      return (
        typeof row.id === "string" &&
        row.sourceName === "Property Market Intel" &&
        row.sourceType === "licensed-dataset" &&
        typeof row.observedAt === "string" &&
        isFiniteNumber(row.rentAmount) &&
        row.rentAmount > 0 &&
        row.rentPeriod === "month" &&
        isFiniteNumber(row.rentMonthly) &&
        row.rentMonthly > 0
      );
    }) &&
    Array.isArray(evidence.warnings) &&
    evidence.warnings.every((warning) => typeof warning === "string")
  );
}

function isDeeperComparableEvidence(
  value: unknown
): value is DeeperComparableEvidenceResult {
  if (!value || typeof value !== "object") return false;

  const evidence = value as Partial<DeeperComparableEvidenceResult>;
  return (
    evidence.evidenceKind === "licensed-comparables" &&
    evidence.recordKind === "historical-rented-records" &&
    evidence.provider === "property-market-intel" &&
    typeof evidence.searchedAt === "string" &&
    typeof evidence.searchAreaDescription === "string" &&
    typeof evidence.dateWindowStart === "string" &&
    typeof evidence.dateWindowEnd === "string" &&
    isFiniteNumber(evidence.totalCount) &&
    isFiniteNumber(evidence.displayedCount) &&
    Array.isArray(evidence.comparables) &&
    evidence.comparables.every((comparable) => {
      if (!comparable || typeof comparable !== "object") return false;
      const row = comparable as DeeperComparableEvidenceResult["comparables"][number];
      return (
        typeof row.id === "string" &&
        row.sourceName === "Property Market Intel" &&
        row.sourceType === "licensed-dataset" &&
        typeof row.observedAt === "string" &&
        isFiniteNumber(row.rentAmount) &&
        row.rentAmount > 0 &&
        row.rentPeriod === "month" &&
        isFiniteNumber(row.rentMonthly) &&
        row.rentMonthly > 0
      );
    }) &&
    Array.isArray(evidence.warnings) &&
    evidence.warnings.every((warning) => typeof warning === "string")
  );
}

function getLocalStorage(): Storage | null {
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}
