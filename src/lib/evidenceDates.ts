export type EvidenceDatePrecision = "day" | "month";

export type ParsedEvidenceDate = {
  date: Date;
  precision: EvidenceDatePrecision;
};

export function parseEvidenceDate(value: string | undefined): ParsedEvidenceDate | null {
  if (!value) return null;

  const trimmed = value.trim();
  if (!trimmed) return null;

  const day = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?Z)?$/);
  if (day) return buildUtcDate(day[1], day[2], day[3], "day");
  const month = trimmed.match(/^(\d{4})-(\d{2})$/);
  return month ? buildUtcDate(month[1], month[2], "01", "month") : null;
}

export function formatEvidenceDate(value: string | undefined): string {
  const parsed = parseEvidenceDate(value);
  if (!parsed) return "Unknown";

  return new Intl.DateTimeFormat("en-GB", {
    day: parsed.precision === "day" ? "numeric" : undefined,
    month: "short",
    year: "numeric",
    timeZone: "UTC"
  }).format(parsed.date);
}

export function formatEvidenceDateRange(start: string, end: string): string {
  return `${formatEvidenceDate(start)} to ${formatEvidenceDate(end)}`;
}

function buildUtcDate(
  year: string,
  month: string,
  day: string,
  precision: EvidenceDatePrecision
): ParsedEvidenceDate | null {
  const numericYear = Number(year);
  const numericMonth = Number(month);
  const numericDay = Number(day);
  const date = new Date(Date.UTC(numericYear, numericMonth - 1, numericDay));

  if (
    Number.isNaN(date.getTime()) ||
    date.getUTCFullYear() !== numericYear ||
    date.getUTCMonth() !== numericMonth - 1 ||
    date.getUTCDate() !== numericDay
  ) {
    return null;
  }

  return { date, precision };
}
