import { Inject, Injectable } from '@nestjs/common';
import { OrderDistributionService } from '../../../domain/services/OrderDistributionService';
import { UNIT_OF_WORK, UnitOfWork } from '../../../ports/UnitOfWork';
import { NoCreatedOrderError } from '../../errors/NoCreatedOrderError';
import { AssignOrderCommand } from './AssignOrderCommand';
import { OrderEventsDispatcher } from '../../events/OrderEventsDispatcher';

@Injectable()
export class AssignOrderHandler {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    private readonly distribution: OrderDistributionService,
    private readonly events: OrderEventsDispatcher,
  ) {}

  async execute(_command: AssignOrderCommand): Promise<void> {
    const updatedOrder = await this.unitOfWork.transaction(
      async ({ orders, couriers }) => {
        const availableCouriers = await couriers.findAllForUpdate();
        const order = await orders.findOneCreatedForUpdate();
        if (!order) throw new NoCreatedOrderError();

        const courier = this.distribution.distributeOrder(
          order,
          availableCouriers,
        );
        await orders.update(order);
        await couriers.update(courier);
        return order;
      },
    );
    await this.events.dispatch(updatedOrder.pullDomainEvents());
  }
}
