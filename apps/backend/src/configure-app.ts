import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { HttpConfig } from './shared/config.ts';

/** Shared by the server and the integration tests, so that both exercise the same HTTP setup. */
export function configureApp(app: NestExpressApplication): void {
  app.enableCors({ origin: app.get(HttpConfig).frontendOrigin, credentials: true, maxAge: 600 });
  app.disable('x-powered-by');
  app.use(cookieParser());
  app.enableShutdownHooks();
}
