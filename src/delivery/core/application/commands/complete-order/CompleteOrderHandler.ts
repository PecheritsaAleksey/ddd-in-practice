import { Inject, Injectable } from '@nestjs/common';
import { Uuid } from '../../../../../common/Uuid';
import { UNIT_OF_WORK, UnitOfWork } from '../../../ports/UnitOfWork';
import { CourierNotFoundError } from '../../errors/CourierNotFoundError';
import { OrderNotFoundError } from '../../errors/OrderNotFoundError';
import { CompleteOrderCommand } from './CompleteOrderCommand';
import { OrderEventsDispatcher } from '../../events/OrderEventsDispatcher';

@Injectable()
export class CompleteOrderHandler {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    private readonly events: OrderEventsDispatcher,
  ) {}

  async execute(command: CompleteOrderCommand): Promise<void> {
    const courierId = Uuid.create(command.courierId);
    const orderId = Uuid.create(command.orderId);

    const updatedOrder = await this.unitOfWork.transaction(
      async ({ couriers, orders }) => {
        const courier = await couriers.findByIdForUpdate(courierId);
        if (!courier) throw new CourierNotFoundError(courierId.toString());

        const order = await orders.findById(orderId);
        if (!order) throw new OrderNotFoundError(orderId.toString());

        courier.completeAssignment(orderId);
        order.complete();
        await couriers.update(courier);
        await orders.update(order);
        return order;
      },
    );
    await this.events.dispatch(updatedOrder.pullDomainEvents());
  }
}
