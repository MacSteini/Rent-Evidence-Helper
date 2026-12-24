import { pmiPageSize } from "../providers/propertyMarketIntelProvider";
import { compareRentWithOfficialBenchmark } from "./officialRentBenchmarks";
import { median } from "./statistics";
import { parseEvidenceDate } from "./evidenceDates";
import type { OfficialBenchmarkComparison, OfficialRentBenchmarkDataset } from "../types/officialRentBenchmark";
import type {
  DeeperComparableEvidenceResult,
  LiveRentalEvidenceResult
} from "../types/liveEvidence";
import type { RentSearchInput } from "../types/rent";
import type { EvidenceMode } from "../types/rentCheckResult";
import { inputLimits, isValidOptionalDate } from "./inputHardening";
import { isSupportedEnglandPostcode } from "./postcode";

const storageKey = "market-rent-check-last-check";
const storageVersion = 7;
const tenancyContexts: Array<RentSearchInput["tenancyContext"]> = [
  "current-rent-only",
  "informal-proposed-increase",
  "formal-form-4a-section-13"
];
type StoredCheck = {
  version: typeof storageVersion;
  input: RentSearchInput;
  pmiStorageConsent?: true;
  liveEvidence?: LiveRentalEvidenceResult;
  deeperComparableEvidence?: DeeperComparableEvidenceResult;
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
  "liveEvidence" | "deeperComparableEvidence"
>;

type RestoredCheck = StoredCheck & {
  officialBenchmarkComparison: OfficialBenchmarkComparison;
  evidenceMode: EvidenceMode;
};

export function readStoredCheck(
  dataset: Pick<OfficialRentBenchmarkDataset, "sourceSha256" | "benchmarks">
): RestoredCheck | RetainedInputs | null {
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
  if ("kind" in parsed) return parsed;
  if (parsed.sourceSha256 === dataset.sourceSha256) {
    const benchmark = dataset.benchmarks.find(row => row.areaCode === parsed.input.localAuthorityCode);
    if (!benchmark) {
      clearStoredCheck();
      return null;
    }
    return {
      ...parsed,
      officialBenchmarkComparison: compareRentWithOfficialBenchmark(parsed.input, benchmark),
      evidenceMode: parsed.liveEvidence ? "official-with-pmi-live" : "official-only"
    };
  }

  // Replace the whole record so even a later rollback cannot revive old evidence.
  const retained: RetainedInputs = {
    version: storageVersion,
    kind: "inputs-only",
    input: parsed.input
  };
  replaceStoredCheck(storage, retained);
  return retained;
}

export function writeStoredCheck(
  input: RentSearchInput,
  evidence: StoredCheckEvidence,
  sourceSha256: string,
  savePmi: { listings?: boolean; records?: boolean } = {}
): boolean {
  const storage = getLocalStorage();
  if (!storage) return false;

  const storedCheck: StoredCheck = {
    version: storageVersion,
    input,
    pmiStorageConsent: savePmi.listings || savePmi.records ? true : undefined,
    // Listing URLs may contain addresses or query strings. Keep them in memory only.
    liveEvidence: savePmi.listings && evidence.liveEvidence
      ? {
          ...evidence.liveEvidence,
          listings: evidence.liveEvidence.listings.map(({ sourceUrl, ...row }) => row)
        }
      : undefined,
    deeperComparableEvidence: savePmi.records ? evidence.deeperComparableEvidence : undefined,
    sourceSha256,
    savedAt: new Date().toISOString()
  };

  return replaceStoredCheck(storage, storedCheck);
}

function replaceStoredCheck(storage: Storage, check: StoredCheck | RetainedInputs): boolean {
  try {
    storage.setItem(storageKey, JSON.stringify(check));
    return true;
  } catch {
    // Avoid retaining an older copy of evidence after consent is withdrawn.
    clearStoredCheck();
    return false;
  }
}

export function clearStoredCheck(): boolean {
  const storage = getLocalStorage();
  if (!storage) return false;

  try {
    storage.removeItem(storageKey);
    return true;
  } catch {
    return false;
  }
}

function isSavedState(candidate: unknown): candidate is StoredCheck | RetainedInputs {
  if (!candidate || typeof candidate !== "object") return false;
  const value = candidate as Partial<StoredCheck> & { kind?: unknown };
  if (value.version !== storageVersion || !isRentSearchInput(value.input)) return false;
  if ("kind" in value) {
    return value.kind === "inputs-only" && Object.keys(value).length === 3;
  }
  const hasPmi = Boolean(value.liveEvidence || value.deeperComparableEvidence);
  return (
    value.pmiStorageConsent === (hasPmi ? true : undefined) &&
    Object.keys(value).every(key => [
      "version", "input", "pmiStorageConsent", "liveEvidence", "deeperComparableEvidence",
      "sourceSha256", "savedAt"
    ].includes(key)) &&
    (value.liveEvidence === undefined || isLiveEvidence(value.liveEvidence)) &&
    (value.deeperComparableEvidence === undefined ||
      isDeeperComparableEvidence(value.deeperComparableEvidence)) &&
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
    input.bathrooms !== undefined && Number.isInteger(input.bathrooms) &&
      input.bathrooms >= inputLimits.bathroomMin && input.bathrooms <= inputLimits.bathroomMax &&
    (input.furnished !== undefined &&
      ["furnished", "part-furnished", "unfurnished", "unknown"].includes(input.furnished)) &&
    (input.condition !== undefined &&
      ["basic", "average", "good", "newly-renovated", "unknown"].includes(input.condition)) &&
    (input.billsIncluded === "unknown" ||
      typeof input.billsIncluded === "boolean") &&
    input.tenancyContext !== undefined && tenancyContexts.includes(input.tenancyContext) &&
    isValidOptionalDate(input.noticeReceivedAt) &&
    isValidOptionalDate(input.proposedIncreaseStartsAt) &&
    (input.noticeSaysForm4A === undefined || typeof input.noticeSaysForm4A === "boolean") &&
    (input.noticeSaysSection13 === undefined || typeof input.noticeSaysSection13 === "boolean")
  );
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

type Evidence = LiveRentalEvidenceResult | DeeperComparableEvidenceResult;

function isDay(value: unknown): value is string {
  return typeof value === "string" && value.length === 10 && parseEvidenceDate(value)?.precision === "day";
}

function hasValidSample(evidence: Partial<Evidence>, rows: unknown): boolean {
  if (!Array.isArray(rows) || rows.length === 0 || rows.length > pmiPageSize || rows.length !== evidence.displayedCount) return false;
  if (typeof evidence.searchedAt !== "string" ||
      parseEvidenceDate(evidence.searchedAt)?.precision !== "day" ||
      typeof evidence.searchAreaDescription !== "string" ||
      evidence.provider !== "property-market-intel" ||
      !Array.isArray(evidence.warnings) ||
      !evidence.warnings.every(warning => typeof warning === "string")) return false;
  if (evidence.totalCount !== undefined &&
      (!Number.isSafeInteger(evidence.totalCount) || evidence.totalCount < 0)) return false;

  const rents: number[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object" || row.sourceUrl !== undefined ||
        typeof row.id !== "string" || row.sourceName !== "Property Market Intel" ||
        row.sourceType !== "licensed-dataset" || row.observedAt !== evidence.searchedAt ||
        !isFiniteNumber(row.rentMonthly) || row.rentMonthly <= 0 ||
        row.rentMonthly !== row.rentAmount || row.rentPeriod !== "month" ||
        (row.postcodeSector !== undefined && typeof row.postcodeSector !== "string") ||
        (row.propertyType !== undefined && typeof row.propertyType !== "string") ||
        (row.bedrooms !== undefined && (!Number.isSafeInteger(row.bedrooms) || row.bedrooms < 0)) ||
        (row.distanceMeters !== undefined && (!isFiniteNumber(row.distanceMeters) || row.distanceMeters < 0))
    ) return false;
    if (evidence.evidenceKind === "licensed-live") {
      if (row.listedDate !== undefined && !isDay(row.listedDate)) return false;
    } else if (evidence.evidenceKind === "licensed-comparables") {
      if (!isDay(row.evidenceDate) || !isDay(evidence.dateWindowStart) ||
          !isDay(evidence.dateWindowEnd) || row.evidenceDate < evidence.dateWindowStart ||
          row.evidenceDate > evidence.dateWindowEnd) return false;
    }
    rents.push(row.rentMonthly);
  }
  return isFiniteNumber(evidence.medianMonthly) &&
    evidence.medianMonthly === median(rents) &&
    evidence.minimumMonthly === Math.min(...rents) &&
    evidence.maximumMonthly === Math.max(...rents);
}

function isLiveEvidence(value: unknown): value is LiveRentalEvidenceResult {
  if (!value || typeof value !== "object") return false;
  const evidence = value as Partial<LiveRentalEvidenceResult>;
  return evidence.evidenceKind === "licensed-live" && hasValidSample(evidence, evidence.listings);
}

function isDeeperComparableEvidence(value: unknown): value is DeeperComparableEvidenceResult {
  if (!value || typeof value !== "object") return false;
  const evidence = value as Partial<DeeperComparableEvidenceResult>;
  return evidence.evidenceKind === "licensed-comparables" &&
    evidence.recordKind === "historical-rented-records" &&
    hasValidSample(evidence, evidence.comparables);
}

function getLocalStorage(): Storage | null {
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}
