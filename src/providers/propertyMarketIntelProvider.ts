import { median, sortNumbers } from "../lib/statistics";
import { parseEvidenceDate } from "../lib/evidenceDates";
import { parsePostcode } from "../lib/postcode";
import type {
  DeeperComparableEvidenceResult,
  DeeperComparableRent,
  LiveEvidenceFailureCode,
  LiveRentalEvidenceResult,
  LiveRentalListing
} from "../types/liveEvidence";
import type { PropertyType, RentSearchInput } from "../types/rent";

const baseUrl = "https://api.propertymarketintel.com/v1";
const providerName = "Property Market Intel";
export const pmiPageSize = 10;
const recentComparableMonths = 12;

type FetchLike = typeof fetch;

export class PmiEvidenceError extends Error {
  constructor(
    public readonly code: LiveEvidenceFailureCode,
    message: string
  ) {
    super(message);
    this.name = "PmiEvidenceError";
  }
}

export function buildPmiListingsUrl(input: RentSearchInput): URL {
  const url = new URL(`${baseUrl}/listings`);
  url.searchParams.set("type", "rent");
  url.searchParams.set("outcode", searchPostcode(input).outwardCode);
  url.searchParams.set("bedrooms", String(input.bedrooms));
  url.searchParams.set("sort", "distance");
  url.searchParams.set("per_page", String(pmiPageSize));

  return url;
}

export type PmiComparableDateWindow = {
  start: string;
  end: string;
};

export function buildPmiComparableDateWindow(
  now: Date = new Date()
): PmiComparableDateWindow {
  if (!Number.isFinite(now.getTime())) {
    throw new PmiEvidenceError("malformed-response", "The PMI search date is invalid.");
  }
  const end = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
  const start = new Date(end);
  start.setUTCMonth(start.getUTCMonth() - recentComparableMonths);

  return {
    start: formatDateParam(start),
    end: formatDateParam(end)
  };
}

export function buildPmiComparablesUrl(
  input: RentSearchInput,
  now: Date = new Date()
): URL {
  const postcodeSector = searchPostcode(input).sector;

  const url = new URL(`${baseUrl}/prices/comparables`);
  const dateWindow = buildPmiComparableDateWindow(now);
  url.searchParams.set("type", "rented");
  url.searchParams.set("postcode", postcodeSector);
  url.searchParams.set("bedrooms", String(input.bedrooms));
  url.searchParams.set("per_page", String(pmiPageSize));
  url.searchParams.set("min_date", dateWindow.start);
  url.searchParams.set("max_date", dateWindow.end);

  return url;
}

export async function searchPmiLiveRentalListings(
  input: RentSearchInput,
  apiKey: string,
  monthlyPricesConfirmed: boolean,
  fetchImpl: FetchLike = fetch
): Promise<LiveRentalEvidenceResult> {
  const value = await requestPmi(
    buildPmiListingsUrl(input), apiKey, monthlyPricesConfirmed, "live listing", fetchImpl
  );
  return normalisePmiListingsResponse(value, input, new Date().toISOString(), monthlyPricesConfirmed);
}

export async function searchPmiDeeperComparables(
  input: RentSearchInput,
  apiKey: string,
  monthlyPricesConfirmed: boolean,
  fetchImpl: FetchLike = fetch
): Promise<DeeperComparableEvidenceResult> {
  const requestedAt = new Date();
  const value = await requestPmi(
    buildPmiComparablesUrl(input, requestedAt), apiKey, monthlyPricesConfirmed, "recent rented-record", fetchImpl
  );
  return normalisePmiComparablesResponse(value, input, requestedAt.toISOString(), monthlyPricesConfirmed);
}

async function requestPmi(
  url: URL,
  apiKey: string,
  monthlyPricesConfirmed: boolean,
  search: string,
  fetchImpl: FetchLike
): Promise<unknown> {
  const key = apiKey.trim();
  if (!key) {
    throw new PmiEvidenceError("missing-key", "Enter a Property Market Intel API key.");
  }
  if (/[\s"':]/.test(key)) {
    throw new PmiEvidenceError("invalid-key", "Paste the PMI key alone, without quotes or an authorisation header.");
  }
  if (!monthlyPricesConfirmed) {
    throw new PmiEvidenceError("unconfirmed-prices", "Confirm the monthly price basis with PMI before searching.");
  }

  let response: Response;
  try {
    response = await fetchImpl(url, {
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json" }
    });
  } catch {
    throw new PmiEvidenceError("network-or-cors", "The request could not reach Property Market Intel.");
  }

  if (response.status === 401 || response.status === 403) {
    throw new PmiEvidenceError("invalid-key", "The Property Market Intel API key was rejected.");
  }
  if (response.status === 402 || response.status === 429) {
    throw new PmiEvidenceError(
      "quota-or-rate-limit", "The Property Market Intel key has reached its quota or rate limit."
    );
  }
  if (!response.ok) {
    throw new PmiEvidenceError("network-or-cors", `Property Market Intel could not return ${search} evidence.`);
  }
  try {
    return await response.json();
  } catch {
    throw new PmiEvidenceError("malformed-response", `Property Market Intel returned a malformed ${search} response.`);
  }
}

export function normalisePmiListingsResponse(
  value: unknown,
  input: RentSearchInput,
  searchedAt: string,
  monthlyPricesConfirmed = false
): LiveRentalEvidenceResult {
  if (!isObject(value)) {
    throw new PmiEvidenceError("malformed-response", "PMI response was not an object.");
  }

  if (!Array.isArray(value.listings)) {
    throw new PmiEvidenceError(
      "malformed-response",
      "PMI response did not include a listings array."
    );
  }

  checkPageSize(value.listings);
  if (value.listings.length && !isRentalResponse(value, "rent")) {
    throw new PmiEvidenceError(
      "malformed-response",
      "PMI did not confirm that these are rental listings in pounds per month. No listings were used."
    );
  }
  const listings = value.listings
    .map((listing, index) => normaliseListing(listing, searchedAt, index, monthlyPricesConfirmed))
    .filter((listing): listing is LiveRentalListing => listing !== null);

  if (listings.length === 0) {
    const returnedCount = value.listings.length;
    throw new PmiEvidenceError(
      "no-listings",
      returnedCount > 0
        ? `Property Market Intel returned ${returnedCount} listing records, but none included a usable monthly asking rent.`
        : buildNoCurrentListingsMessage(input)
    );
  }

  const rents = sortNumbers(listings.map((listing) => listing.rentMonthly));

  return {
    evidenceKind: "licensed-live",
    provider: "property-market-intel",
    searchedAt,
    searchAreaDescription: `${searchPostcode(input).outwardCode} postcode district`,
    totalCount: recordCount(value.total_count),
    displayedCount: listings.length,
    medianMonthly: median(rents),
    minimumMonthly: rents[0],
    maximumMonthly: rents[rents.length - 1],
    listings,
    warnings: [
      "Property Market Intel listing prices are treated as live asking rents, not achieved rents."
    ]
  };
}

export function normalisePmiComparablesResponse(
  value: unknown,
  input: RentSearchInput,
  searchedAt: string,
  monthlyPricesConfirmed = false
): DeeperComparableEvidenceResult {
  if (!isObject(value)) {
    throw new PmiEvidenceError("malformed-response", "PMI response was not an object.");
  }

  if (!Array.isArray(value.comparables)) {
    throw new PmiEvidenceError(
      "malformed-response",
      "PMI response did not include a comparables array."
    );
  }

  const postcodeSector = searchPostcode(input).sector;
  checkPageSize(value.comparables);
  const dateWindow = buildPmiComparableDateWindow(new Date(searchedAt));
  if (value.comparables.length && !isRentalResponse(value, "rented")) {
    throw new PmiEvidenceError(
      "malformed-response",
      "PMI did not confirm that these are rented records in pounds per month. No records were used."
    );
  }
  const priced = value.comparables
    .map((comparable, index) =>
      normaliseComparable(comparable, searchedAt, index, monthlyPricesConfirmed)
    )
    .filter((comparable): comparable is DeeperComparableRent => comparable !== null);
  if (value.comparables.length && !priced.length) {
    throw new PmiEvidenceError("no-listings", "PMI returned no usable monthly rented amounts.");
  }
  const comparables = priced.filter((comparable) =>
    isComparableInsideDateWindow(comparable, dateWindow)
  );

  if (comparables.length === 0) {
    const returnedCount = value.comparables.length;
    const recentOnlyMessage =
      "Older PMI records may still exist, but this tool does not include records outside the last 12 months. Use the ONS benchmark and evidence you collect yourself.";
    throw new PmiEvidenceError(
      "no-listings",
      returnedCount > 0
        ? `PMI returned records, but none within the last 12 months for this postcode sector. ${recentOnlyMessage}`
        : `Property Market Intel returned no recent rented records for this postcode sector in the last 12 months. ${recentOnlyMessage}`
    );
  }

  const rents = sortNumbers(comparables.map((comparable) => comparable.rentMonthly));

  return {
    evidenceKind: "licensed-comparables",
    recordKind: "historical-rented-records",
    provider: "property-market-intel",
    searchedAt,
    searchAreaDescription: `${postcodeSector} postcode sector`,
    dateWindowStart: dateWindow.start,
    dateWindowEnd: dateWindow.end,
    totalCount: recordCount(value.total_count),
    displayedCount: comparables.length,
    medianMonthly: median(rents),
    minimumMonthly: rents[0],
    maximumMonthly: rents[rents.length - 1],
    comparables,
    warnings: [
      "Property Market Intel recent rented records are historical rented-record context, not current live listings or a market-rent decision.",
      "The recent rented-record check may cost 5 PMI credits each time it is run."
    ]
  };
}

function checkPageSize(rows: unknown[]) {
  if (rows.length > pmiPageSize) {
    throw new PmiEvidenceError("malformed-response", "PMI returned more records than the requested page size.");
  }
}

function searchPostcode(input: RentSearchInput) {
  const postcode = parsePostcode(input.postcode);
  if (!postcode) throw new PmiEvidenceError("invalid-postcode", "Enter a valid postcode before searching.");
  return postcode;
}

function buildNoCurrentListingsMessage(input: RentSearchInput): string {
  const district = searchPostcode(input).outwardCode;
  return `PMI returned no current live rental listings for the wider postcode district, such as ${district}. This does not rule out recent rented records or official benchmark evidence.`;
}

export function liveEvidenceErrorMessage(error: unknown): string {
  if (error instanceof PmiEvidenceError) return error.message;
  return "Live listing evidence is unavailable. The ONS benchmark still applies.";
}

export function deeperComparableErrorMessage(error: unknown): string {
  if (error instanceof PmiEvidenceError) return error.message;
  return "Recent rented-record evidence is unavailable. The ONS benchmark still applies.";
}

type RentalKind = "rent" | "rented";

function matchesRentalType(value: unknown, kind: RentalKind): boolean {
  return value === kind || (kind === "rent" && value === "lettings");
}

function compatibleRentFields(value: Record<string, unknown>, kind: RentalKind): boolean {
  return (
    [value.type, value.comp_type, value.listing_type].every(
      type => type === undefined || matchesRentalType(type, kind)
    ) &&
    (value.currency === undefined || value.currency === "GBP") &&
    [value.price_period, value.rent_period, value.period].every(
      period => period === undefined || period === "month" || period === "monthly" || period === "pcm"
    )
  );
}

function isRentalResponse(value: Record<string, unknown>, kind: RentalKind): boolean {
  const echo = kind === "rent" ? value.type : value.comp_type;
  return matchesRentalType(echo, kind) && compatibleRentFields(value, kind);
}

function monthlyRent(
  row: Record<string, unknown>,
  kind: RentalKind,
  monthlyPricesConfirmed: boolean
): number | null {
  if (!compatibleRentFields(row, kind)) return null;
  // PMI documents GBP for price, but does not specify the rental period.
  const price = row.price;
  return monthlyPricesConfirmed && typeof price === "number" &&
    Number.isFinite(price) && price > 0 ? price : null;
}

function normaliseListing(
  row: unknown,
  searchedAt: string,
  index: number,
  monthlyPricesConfirmed: boolean
): LiveRentalListing | null {
  if (!isObject(row)) return null;
  const rentAmount = monthlyRent(row, "rent", monthlyPricesConfirmed);
  if (!rentAmount) return null;

  const postcodeSector =
    typeof row.postcode === "string"
      ? parsePostcode(row.postcode)?.sector
      : undefined;

  return {
    id: `pmi-listing-${index + 1}`,
    sourceName: providerName,
    sourceType: "licensed-dataset",
    sourceUrl: listingLink(row.url),
    observedAt: searchedAt,
    postcodeSector,
    rentAmount,
    rentPeriod: "month",
    rentMonthly: rentAmount,
    bedrooms: recordCount(row.bedrooms),
    propertyType: mapPmiPropertyType(row.property_type),
    listedDate: evidenceDay(row.listed_date),
    distanceMeters: nonNegativeNumber(row.distance_m)
  };
}

function normaliseComparable(
  row: unknown,
  searchedAt: string,
  index: number,
  monthlyPricesConfirmed: boolean
): DeeperComparableRent | null {
  if (!isObject(row)) return null;
  const rentAmount = monthlyRent(row, "rented", monthlyPricesConfirmed);
  if (!rentAmount) return null;

  const postcodeSector =
    typeof row.postcode === "string"
      ? parsePostcode(row.postcode)?.sector
      : undefined;

  return {
    id: `pmi-comparable-${index + 1}`,
    sourceName: providerName,
    sourceType: "licensed-dataset",
    observedAt: searchedAt,
    postcodeSector,
    rentAmount,
    rentPeriod: "month",
    rentMonthly: rentAmount,
    bedrooms: recordCount(row.bedrooms),
    propertyType: mapPmiPropertyType(row.property_type),
    evidenceDate: evidenceDay(row.date),
    distanceMeters: nonNegativeNumber(row.distance_m)
  };
}

function isComparableInsideDateWindow(
  comparable: DeeperComparableRent,
  dateWindow: PmiComparableDateWindow
): boolean {
  const parsed = parseEvidenceDate(comparable.evidenceDate);
  if (!parsed) return false;

  const start = parseEvidenceDate(dateWindow.start);
  const end = parseEvidenceDate(dateWindow.end);
  if (!start || !end) return false;

  return (
    parsed.date.getTime() >= start.date.getTime() &&
    parsed.date.getTime() <= end.date.getTime()
  );
}

function formatDateParam(date: Date): string {
  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, "0"),
    String(date.getUTCDate()).padStart(2, "0")
  ].join("-");
}

function mapPmiPropertyType(value: unknown): PropertyType | undefined {
  if (typeof value !== "string") return undefined;
  const normalised = value.trim().toLowerCase();
  if (normalised === "f") return "flat";
  if (normalised === "s") return "studio";
  if (normalised === "r") return "room";
  if (normalised === "h" || normalised === "d" || normalised === "t") return "house";
  if (normalised.includes("flat") || normalised.includes("apartment")) return "flat";
  if (normalised.includes("maisonette")) return "maisonette";
  if (normalised.includes("studio")) return "studio";
  if (normalised.includes("room")) return "room";
  if (
    normalised.includes("terrace") ||
    normalised.includes("detached") ||
    normalised.includes("bungalow") ||
    normalised.includes("house")
  ) {
    return "house";
  }
  return "other";
}

function listingLink(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password) return url.href;
  } catch {
    // An unusable source link does not invalidate the rent.
  }
  return undefined;
}

function evidenceDay(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const parsed = parseEvidenceDate(value);
  return parsed?.precision === "day" ? parsed.date.toISOString().slice(0, 10) : undefined;
}

function nonNegativeNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
}

function recordCount(value: unknown): number | undefined {
  return Number.isSafeInteger(value) ? nonNegativeNumber(value) : undefined;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
