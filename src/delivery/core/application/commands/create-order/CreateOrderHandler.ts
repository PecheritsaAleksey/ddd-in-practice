import { Inject, Injectable } from '@nestjs/common';
import { randomInt } from 'crypto';
import { Uuid } from '../../../../../common/Uuid';
import { Location } from '../../../domain/model/Location';
import { Volume } from '../../../domain/model/Volume';
import { Order } from '../../../domain/model/order/Order';
import {
  ORDER_REPOSITORY,
  OrderRepository,
} from '../../../ports/OrderRepository';
import { CreateOrderCommand } from './CreateOrderCommand';

@Injectable()
export class CreateOrderHandler {
  constructor(
    @Inject(ORDER_REPOSITORY) private readonly orders: OrderRepository,
  ) {}

  async execute(command: CreateOrderCommand): Promise<void> {
    const id = Uuid.create(command.orderId);
    const volume = Volume.create(command.volume);
    const min = Location.MIN_COORDINATE;
    const maxExclusive = Location.MAX_COORDINATE + 1;
    const location = Location.create(
      randomInt(min, maxExclusive),
      randomInt(min, maxExclusive),
    );
    const order = new Order(id, location, volume);

    await this.orders.add(order);
  }
}
