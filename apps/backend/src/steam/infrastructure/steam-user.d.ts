/** The few parts of the library that we use. It ships no types. */
declare module 'steam-user' {
  import type { EventEmitter } from 'node:events';

  interface ProductInfo {
    apps: Record<string, { appinfo: unknown }>;
    packages: Record<string, { packageinfo: unknown }>;
  }

  export default class SteamUser extends EventEmitter {
    constructor(options: {
      autoRelogin: boolean;
      dataDirectory: null;
      enablePicsCache: boolean;
    });
    logOn(details: { anonymous: true }): void;
    logOff(): void;
    getProductInfo(
      appids: number[],
      packageIds: number[],
      includeTokens: boolean,
    ): Promise<ProductInfo>;
  }
}
