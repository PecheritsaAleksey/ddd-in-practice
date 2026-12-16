import { Injectable } from '@nestjs/common';
import { DomainEvent } from '../../../../common/DomainEvent';
import { OrderAssigned } from '../../domain/events/OrderAssigned';
import { OrderCompleted } from '../../domain/events/OrderCompleted';
import { OrderAssignedHandler } from './OrderAssignedHandler';
import { OrderCompletedHandler } from './OrderCompletedHandler';

@Injectable()
export class OrderEventsDispatcher {
  constructor(
    private readonly assigned: OrderAssignedHandler,
    private readonly completed: OrderCompletedHandler,
  ) {}

  async dispatch(events: readonly DomainEvent[]): Promise<void> {
    for (const event of events) {
      if (event instanceof OrderAssigned) await this.assigned.handle(event);
      else if (event instanceof OrderCompleted)
        await this.completed.handle(event);
      else throw new Error(`Unknown domain event: ${event.type}`);
    }
  }
}
