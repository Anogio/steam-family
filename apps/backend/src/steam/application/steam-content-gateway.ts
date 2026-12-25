export interface PurchasableGame {
  appid: number;
  /** The package that the store sells, which tells the files that a buyer gets. */
  packageId: number | null;
}

/** Steam's own catalog of game files, which its web API does not offer. */
export abstract class SteamContentGateway {
  /** Bytes by AppID. Games whose size is unknown are absent from the result. */
  abstract getInstalledSizes(games: PurchasableGame[]): Promise<Map<number, number>>;
}
