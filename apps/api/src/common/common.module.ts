import { Global, Module } from '@nestjs/common';
import { AccountThrottle } from './account-throttle';
import { CLOCK, systemClock } from './clock';

@Global()
@Module({
  providers: [{ provide: CLOCK, useValue: systemClock }, AccountThrottle],
  exports: [CLOCK, AccountThrottle],
})
export class CommonModule {}
