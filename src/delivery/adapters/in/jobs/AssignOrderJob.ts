import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { AssignOrderCommand } from '../../../core/application/commands/assign-order/AssignOrderCommand';
import { AssignOrderHandler } from '../../../core/application/commands/assign-order/AssignOrderHandler';
import { NoCreatedOrderError } from '../../../core/application/errors/NoCreatedOrderError';
import { NoAvailableCourierError } from '../../../core/domain/errors/NoAvailableCourierError';

@Injectable()
export class AssignOrderJob {
  private readonly logger = new Logger(AssignOrderJob.name);
  private running = false;

  constructor(private readonly assignOrder: AssignOrderHandler) {}

  @Interval(1000)
  async run(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.assignOrder.execute(new AssignOrderCommand());
    } catch (error) {
      if (
        error instanceof NoCreatedOrderError ||
        error instanceof NoAvailableCourierError
      )
        return;
      this.logger.error(
        'Failed to assign order',
        error instanceof Error ? error.stack : undefined,
      );
    } finally {
      this.running = false;
    }
  }
}
