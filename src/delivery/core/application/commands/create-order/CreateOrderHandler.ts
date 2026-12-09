import { Inject, Injectable } from '@nestjs/common';
import { Uuid } from '../../../../../common/Uuid';
import { Volume } from '../../../domain/model/Volume';
import { Order } from '../../../domain/model/order/Order';
import {
  ORDER_REPOSITORY,
  OrderRepository,
} from '../../../ports/OrderRepository';
import { GEO_PORT, GeoPort } from '../../../ports/GeoPort';
import { CreateOrderCommand } from './CreateOrderCommand';

@Injectable()
export class CreateOrderHandler {
  constructor(
    @Inject(ORDER_REPOSITORY) private readonly orders: OrderRepository,
    @Inject(GEO_PORT) private readonly geo: GeoPort,
  ) {}

  async execute(command: CreateOrderCommand): Promise<void> {
    const id = Uuid.create(command.orderId);
    const volume = Volume.create(command.volume);
    const location = await this.geo.getLocation({
      country: command.country,
      city: command.city,
      street: command.street,
      house: command.house,
      apartment: command.apartment,
    });
    const order = new Order(id, location, volume);

    await this.orders.add(order);
  }
}
