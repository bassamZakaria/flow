import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DailyPlannerService } from './daily-planner.service';

@Injectable()
export class DailyPlannerScheduler {
  private readonly logger = new Logger(DailyPlannerScheduler.name);

  constructor(private readonly service: DailyPlannerService) {}

  // 05:00 weekdays — seed today's empty daily_plan rows for active members.
  // Idempotent on (user_id, plan_date) and guarded by pg advisory lock so
  // multi-replica api deploys cannot double-fire.
  @Cron('0 5 * * 1-5')
  async seed(): Promise<void> {
    try {
      const result = await this.service.seedToday();
      this.logger.log(`seed created=${result.created} skipped=${result.skipped}`);
    } catch (err) {
      this.logger.error(`seed failed: ${(err as Error).message}`);
    }
  }

  // 20:00 weekdays — roll up actual_minutes from time_entry into the plan
  // and compute eta_accuracy_pct. Idempotent re-run via /admin/daily-plan/rollup
  // (admin endpoint deferred to a follow-up — see docs/superpowers/specs/...).
  @Cron('0 20 * * 1-5')
  async rollup(): Promise<void> {
    try {
      const result = await this.service.rollupActuals();
      this.logger.log(`rollup updated=${result.updated}`);
    } catch (err) {
      this.logger.error(`rollup failed: ${(err as Error).message}`);
    }
  }
}
