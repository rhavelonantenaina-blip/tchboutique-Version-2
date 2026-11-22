import { Module } from '@nestjs/common';
import { LegacyApiAdapter } from './legacy-api.adapter.ts';

@Module({
  providers: [LegacyApiAdapter],
  exports: [LegacyApiAdapter],
})
export class LegacyApiModule {}
