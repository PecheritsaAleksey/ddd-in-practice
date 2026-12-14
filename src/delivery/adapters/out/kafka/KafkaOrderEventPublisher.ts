import {
  Inject,
  Injectable,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Producer } from 'kafkajs';
import { Uuid } from '../../../../common/Uuid';
import { OrderEventPublisher } from '../../../core/ports/OrderEventPublisher';
import {
  OrderAssignedIntegrationEvent,
  OrderCompletedIntegrationEvent,
} from './generated/order_events';

export const ORDER_KAFKA_PRODUCER = Symbol('ORDER_KAFKA_PRODUCER');

@Injectable()
export class KafkaOrderEventPublisher
  implements OrderEventPublisher, OnApplicationBootstrap, OnModuleDestroy
{
  constructor(
    @Inject(ORDER_KAFKA_PRODUCER) private readonly producer: Producer,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.producer.connect();
  }

  async publishAssigned(orderId: Uuid): Promise<void> {
    const data = { orderId: orderId.toString() };
    await this.send(
      'OrderAssignedIntegrationEvent',
      data,
      OrderAssignedIntegrationEvent.encode(data).finish(),
    );
  }

  async publishCompleted(orderId: Uuid): Promise<void> {
    const data = { orderId: orderId.toString() };
    await this.send(
      'OrderCompletedIntegrationEvent',
      data,
      OrderCompletedIntegrationEvent.encode(data).finish(),
    );
  }

  private async send(
    eventType: string,
    data: { orderId: string },
    value: Uint8Array,
  ): Promise<void> {
    await this.producer.send({
      topic: 'order.events',
      messages: [
        {
          key: data.orderId,
          value: Buffer.from(value),
          headers: {
            event_id: randomUUID(),
            event_type: eventType,
            occurred_at: new Date().toISOString(),
            json: JSON.stringify(data),
          },
        },
      ],
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.producer.disconnect();
  }
}
