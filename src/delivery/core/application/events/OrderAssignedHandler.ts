import { Inject, Injectable } from '@nestjs/common';
import { OrderAssigned } from '../../domain/events/OrderAssigned';
import {
  ORDER_EVENT_PUBLISHER,
  OrderEventPublisher,
} from '../../ports/OrderEventPublisher';

@Injectable()
export class OrderAssignedHandler {
  constructor(
    @Inject(ORDER_EVENT_PUBLISHER)
    private readonly publisher: OrderEventPublisher,
  ) {}

  async handle(event: OrderAssigned): Promise<void> {
    await this.publisher.publishAssigned(event.orderId);
  }
}
