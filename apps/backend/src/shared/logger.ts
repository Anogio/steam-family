import { ConsoleLogger } from '@nestjs/common';

export function createLogger(): ConsoleLogger {
  const isProduction = process.env.NODE_ENV === 'production';
  return new ConsoleLogger({ json: isProduction, colors: !isProduction });
}
