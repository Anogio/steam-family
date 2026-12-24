/** SteamID64 of the first individual account in the public universe. */
const FIRST_INDIVIDUAL_ID = 76561197960265728n;
const ACCOUNT_NUMBER_SPAN = 1n << 32n;

/** Accepts only individual Steam accounts: group, server and malformed IDs are rejected. */
export function isSteamId64(value: string): boolean {
  if (!/^[0-9]{17}$/.test(value)) return false;
  const accountNumber = BigInt(value) - FIRST_INDIVIDUAL_ID;
  return accountNumber > 0n && accountNumber < ACCOUNT_NUMBER_SPAN;
}
