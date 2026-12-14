import { Inject, Injectable } from '@nestjs/common';
import { OrderCompleted } from '../../domain/events/OrderCompleted';
import {
  ORDER_EVENT_PUBLISHER,
  OrderEventPublisher,
} from '../../ports/OrderEventPublisher';

@Injectable()
export class OrderCompletedHandler {
  constructor(
    @Inject(ORDER_EVENT_PUBLISHER)
    private readonly publisher: OrderEventPublisher,
  ) {}

  async handle(event: OrderCompleted): Promise<void> {
    await this.publisher.publishCompleted(event.orderId);
  }
}
