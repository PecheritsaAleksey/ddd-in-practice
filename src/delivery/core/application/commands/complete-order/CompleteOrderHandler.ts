import { Inject, Injectable } from '@nestjs/common';
import { Uuid } from '../../../../../common/Uuid';
import { OrderStatus } from '../../../domain/model/order/OrderStatus';
import { UNIT_OF_WORK, UnitOfWork } from '../../../ports/UnitOfWork';
import { CourierNotFoundError } from '../../errors/CourierNotFoundError';
import { OrderNotFoundError } from '../../errors/OrderNotFoundError';
import { CompleteOrderCommand } from './CompleteOrderCommand';

@Injectable()
export class CompleteOrderHandler {
  constructor(@Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork) {}

  async execute(command: CompleteOrderCommand): Promise<void> {
    const courierId = Uuid.create(command.courierId);
    const orderId = Uuid.create(command.orderId);

    await this.unitOfWork.transaction(async ({ couriers, orders }) => {
      const courier = await couriers.findById(courierId);
      if (!courier) throw new CourierNotFoundError(courierId.toString());

      const order = await orders.findById(orderId);
      if (!order) throw new OrderNotFoundError(orderId.toString());

      courier.completeAssignment(orderId);
      order.setStatus(OrderStatus.Completed);
      await couriers.update(courier);
      await orders.update(order);
    });
  }
}
