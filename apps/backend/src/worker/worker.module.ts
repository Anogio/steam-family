import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.ts';
import { CollectionModule } from '../library/collection.module.ts';

@Module({ imports: [DatabaseModule, CollectionModule] })
export class WorkerModule {}
