import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { Consumer, EachMessagePayload } from 'kafkajs';
import { CreateOrderCommand } from '../../../core/application/commands/create-order/CreateOrderCommand';
import { CreateOrderHandler } from '../../../core/application/commands/create-order/CreateOrderHandler';
import { OrderAlreadyExistsError } from '../../../core/application/errors/OrderAlreadyExistsError';
import { BasketConfirmedIntegrationEvent } from './generated/basket_events';

export const BASKET_KAFKA_CONSUMER = Symbol('BASKET_KAFKA_CONSUMER');
const BASKET_CONFIRMED = 'BasketConfirmedIntegrationEvent';

@Injectable()
export class BasketEventsConsumer
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(BasketEventsConsumer.name);

  constructor(
    @Inject(BASKET_KAFKA_CONSUMER) private readonly consumer: Consumer,
    private readonly createOrder: CreateOrderHandler,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.consumer.connect();
    await this.consumer.subscribe({
      topic: 'basket.events',
      fromBeginning: false,
    });
    await this.consumer.run({
      eachMessage: (payload) => this.handleMessage(payload),
    });
  }

  async handleMessage({ message }: EachMessagePayload): Promise<void> {
    const eventType = message.headers?.event_type;
    if (!eventType || Array.isArray(eventType)) {
      throw new Error('Basket event_type header is missing or invalid');
    }
    if (eventType.toString() !== BASKET_CONFIRMED) return;
    if (!message.value) throw new Error('Basket event value is missing');

    const event = BasketConfirmedIntegrationEvent.decode(message.value);
    if (!event.address) throw new Error('Basket event address is missing');
    const { country, city, street, house, apartment } = event.address;
    const command = new CreateOrderCommand(
      event.basketId,
      country,
      city,
      street,
      house,
      apartment,
      event.volume,
    );

    try {
      await this.createOrder.execute(command);
    } catch (error) {
      if (error instanceof OrderAlreadyExistsError) {
        this.logger.debug(`Order already exists: ${event.basketId}`);
        return;
      }
      throw error;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.consumer.disconnect();
  }
}
