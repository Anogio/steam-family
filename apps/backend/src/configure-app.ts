import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';

/** Shared by the server and the integration tests, so that both exercise the same HTTP setup. */
export function configureApp(app: NestExpressApplication): void {
  // CORS stays disabled: browsers reach the API through the frontend's own origin.
  app.disable('x-powered-by');
  app.use(cookieParser());
  app.enableShutdownHooks();
}
