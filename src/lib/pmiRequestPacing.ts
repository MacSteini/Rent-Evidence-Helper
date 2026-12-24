export const pmiCooldownMs = 10_000;

export function getPmiCooldownMs(
  lastAttemptAt: number | null,
  now = Date.now()
): number {
  if (lastAttemptAt === null) return 0;
  return Math.max(0, pmiCooldownMs - (now - lastAttemptAt));
}

export function getPmiCooldownSeconds(
  lastAttemptAt: number | null,
  now = Date.now()
): number {
  return Math.ceil(getPmiCooldownMs(lastAttemptAt, now) / 1_000);
}

export function buildPmiCooldownMessage(seconds: number): string {
  return `This app waits 10 seconds between PMI requests. Wait ${seconds} ${seconds === 1 ? "second" : "seconds"} before running live evidence again.`;
}
