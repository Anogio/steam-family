import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.ts';
import { configureApp } from './configure-app.ts';
import { HttpConfig } from './shared/config.ts';
import { createLogger } from './shared/logger.ts';

const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: createLogger() });
configureApp(app);
// Railway's private network uses IPv6. This address accepts IPv4 connections as well.
await app.listen(app.get(HttpConfig).port, '::');
