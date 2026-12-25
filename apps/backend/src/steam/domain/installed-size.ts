/** A set of files that Steam installs, with only what matters to tell their size. */
export interface Depot {
  id: number;
  /** Bytes, or `null` when Steam does not say. */
  size: number | null;
  /** Empty when the depot is for every system. */
  systems: string[];
  language: string | null;
  architecture: string | null;
  /** The other app that provides the files, if any. */
  sourceAppid: number | null;
  /** Extra content, regional variants and opt-in files. */
  isExtra: boolean;
}

/** Shared runtimes such as DirectX, which Steam installs once for every game. */
export const REDISTRIBUTABLES_APPID = 228980;
/** Depots that are this close in size may be variants of the same files. */
const VARIANT_RATIO = 0.9;
/** Smaller parts of a game do not change its size noticeably. */
const NOTABLE_SHARE = 0.1;

/**
 * The bytes that the game takes on Windows, in English and without extra content.
 * `null` when Steam's data does not settle it.
 */
export function installedSize(depots: Depot[], purchasedDepotIds: Set<number>): number | null {
  const installable = depots.filter(
    (depot) =>
      !depot.isExtra &&
      depot.sourceAppid !== REDISTRIBUTABLES_APPID &&
      (depot.systems.length === 0 || depot.systems.includes('windows')) &&
      (depot.language === null || depot.language === 'english'),
  );
  const purchased = installable.filter((depot) => purchasedDepotIds.has(depot.id));
  const isPurchaseKnown = purchased.some((depot) => depot.size !== null);
  const candidates = isPurchaseKnown ? purchased : installable;
  if (candidates.some((depot) => depot.sourceAppid !== null && depot.size === null)) return null;

  const has64Bit = candidates.some((depot) => depot.architecture === '64' && depot.size !== null);
  const sizes = candidates
    .filter((depot) => !has64Bit || depot.architecture !== '32')
    .map((depot) => depot.size ?? 0);
  const total = sizes.reduce((sum, size) => sum + size, 0);
  if (total === 0 || (!isPurchaseKnown && mayHoldVariants(sizes, total))) return null;
  return total;
}

function mayHoldVariants(sizes: number[], total: number): boolean {
  const notable = sizes.filter((size) => size > total * NOTABLE_SHARE).toSorted((a, b) => b - a);
  return notable.some((size, index) => size > (notable[index - 1] ?? Infinity) * VARIANT_RATIO);
}
