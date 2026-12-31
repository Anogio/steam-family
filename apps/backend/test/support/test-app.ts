import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type pg from 'pg';
import { inject } from 'vitest';
import { ADVISOR_MODEL } from '../../src/advisor/advisor-model.ts';
import { AppModule } from '../../src/app.module.ts';
import { AuthService } from '../../src/auth/auth.service.ts';
import { configureApp } from '../../src/configure-app.ts';
import { DATABASE_POOL } from '../../src/database/database.provider.ts';
import { CollectLibraries } from '../../src/library/application/collect-libraries.ts';
import { RunDailyCollection } from '../../src/library/application/run-daily-collection.ts';
import { CollectionModule } from '../../src/library/collection.module.ts';
import { SteamContentGateway } from '../../src/steam/application/steam-content-gateway.ts';
import { SteamGateway } from '../../src/steam/application/steam-gateway.ts';
import { SteamWishes } from '../../src/wishlist/steam-wishes.ts';
import { asAdmin, databaseUrl } from './databases.ts';
import { FakeAdvisorModel } from './fake-advisor-model.ts';
import { FakeSteam } from './fake-steam.ts';

export const ORIGIN = 'http://localhost:3000';
export const API_ORIGIN = 'http://localhost:3001';

export const ALICE = '76561197960265801';
export const BOB = '76561197960265802';
export const CAROL = '76561197960265803';

export interface ApiResponse {
  status: number;
  // Test assertions read arbitrary JSON.
  // biome-ignore lint/suspicious/noExplicitAny: see above
  body: any;
}

export class ApiClient {
  constructor(
    private readonly baseUrl: string,
    private readonly cookie: string | null,
  ) {}

  get = (path: string) => this.send('GET', path);
  post = (path: string, body?: unknown) => this.send('POST', path, body);
  put = (path: string, body?: unknown) => this.send('PUT', path, body);
  patch = (path: string, body: unknown) => this.send('PATCH', path, body);
  delete = (path: string) => this.send('DELETE', path);

  /** Asks the advisor, and reads its answer to the end. Earlier questions and answers alternate. */
  async ask(
    familyPath: string,
    question: string,
    earlier: string[] = [],
  ): Promise<{ status: number; stream: string }> {
    const messages = [...earlier, question].map((text, index) => ({
      role: index % 2 === 0 ? 'user' : 'assistant',
      text,
    }));
    const response = await this.request('POST', `${familyPath}/advisor`, { messages });
    return { status: response.status, stream: await response.text() };
  }

  async send(
    method: string,
    path: string,
    body?: unknown,
    headers: Record<string, string> = { origin: ORIGIN },
  ): Promise<ApiResponse> {
    const response = await this.request(method, path, body, headers);
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
  }

  request(
    method: string,
    path: string,
    body?: unknown,
    headers: Record<string, string> = { origin: ORIGIN },
    signal?: AbortSignal,
  ): Promise<Response> {
    return fetch(this.baseUrl + path, {
      method,
      redirect: 'manual',
      signal,
      headers: {
        ...headers,
        ...(this.cookie ? { cookie: this.cookie } : {}),
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }
}

export class TestApp {
  private constructor(
    readonly nest: NestExpressApplication,
    readonly steam: FakeSteam,
    readonly advisorModel: FakeAdvisorModel,
    readonly url: string,
    readonly pool: pg.Pool,
    private readonly databaseName: string,
  ) {}

  static async start(): Promise<TestApp> {
    const databaseName = `test_${randomUUID().replaceAll('-', '')}`;
    await asAdmin(`CREATE DATABASE ${databaseName} TEMPLATE ${inject('templateDatabase')}`);
    Object.assign(process.env, {
      NODE_ENV: 'test',
      DATABASE_URL: databaseUrl(databaseName),
      STEAM_API_KEY: 'unused-in-tests',
      SESSION_SECRET: 'test-session-secret-of-at-least-32-characters',
      FRONTEND_URL: ORIGIN,
      STEAM_OPENID_REALM: API_ORIGIN,
      STEAM_OPENID_RETURN_URL: `${API_ORIGIN}/auth/steam/callback`,
    });
    const steam = new FakeSteam();
    const advisorModel = new FakeAdvisorModel();
    const module = await Test.createTestingModule({ imports: [AppModule, CollectionModule] })
      .overrideProvider(SteamGateway)
      .useValue(steam)
      .overrideProvider(SteamContentGateway)
      .useValue(steam.content)
      .overrideProvider(ADVISOR_MODEL)
      .useValue(advisorModel.model)
      .compile();
    const nest = module.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(nest);
    await nest.listen(0, '127.0.0.1');
    const { port } = nest.getHttpServer().address() as AddressInfo;
    const pool = nest.get<pg.Pool>(DATABASE_POOL);
    const url = `http://127.0.0.1:${port}`;
    return new TestApp(nest, steam, advisorModel, url, pool, databaseName);
  }

  async stop(): Promise<void> {
    await this.nest.close();
    await asAdmin(`DROP DATABASE IF EXISTS ${this.databaseName} WITH (FORCE)`);
  }

  anonymous(): ApiClient {
    return new ApiClient(this.url, null);
  }

  /** Signs in as if Steam had just confirmed this identity. */
  async signIn(steamId64: string): Promise<ApiClient> {
    const { token } = await this.nest.get(AuthService).logIn(steamId64);
    return new ApiClient(this.url, `steam_family_session=${token}`);
  }

  runDailyCollection() {
    return this.nest.get(RunDailyCollection).execute();
  }

  collect(steamAccountId: string) {
    return this.nest.get(CollectLibraries).collectOne(steamAccountId);
  }

  /** Adds a member who must be accepted, and returns the id of their Steam account. */
  async addMember(client: ApiClient, familyPath: string, steamId64: string): Promise<string> {
    const { status } = await client.post(`${familyPath}/members`, { steamId64 });
    if (status !== 204) throw new Error(`Adding a member answered with HTTP ${status}`);
    const { body } = await client.get(`${familyPath}/members`);
    return body.find((member: { steamId64: string }) => member.steamId64 === steamId64)
      .steamAccountId;
  }

  // biome-ignore lint/suspicious/noExplicitAny: test assertions read arbitrary columns
  async query(sql: string, params: unknown[] = []): Promise<any[]> {
    return (await this.pool.query(sql, params)).rows;
  }

  async reset(): Promise<void> {
    this.steam.reset();
    this.advisorModel.reset();
    this.nest.get(SteamWishes, { strict: false }).clear();
    await this.query(
      'TRUNCATE steam_accounts, games, families, family_tags, users, sessions CASCADE',
    );
  }
}
