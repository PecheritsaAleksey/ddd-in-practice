import { Uuid } from '../../../../../../src/common/Uuid';
import { AssignOrderCommand } from '../../../../../../src/delivery/core/application/commands/assign-order/AssignOrderCommand';
import { AssignOrderHandler } from '../../../../../../src/delivery/core/application/commands/assign-order/AssignOrderHandler';
import { NoCreatedOrderError } from '../../../../../../src/delivery/core/application/errors/NoCreatedOrderError';
import { NoAvailableCourierError } from '../../../../../../src/delivery/core/domain/errors/NoAvailableCourierError';
import { Location } from '../../../../../../src/delivery/core/domain/model/Location';
import { Volume } from '../../../../../../src/delivery/core/domain/model/Volume';
import { Courier } from '../../../../../../src/delivery/core/domain/model/courier/Courier';
import { Order } from '../../../../../../src/delivery/core/domain/model/order/Order';
import { OrderStatus } from '../../../../../../src/delivery/core/domain/model/order/OrderStatus';
import { OrderDistributionService } from '../../../../../../src/delivery/core/domain/services/OrderDistributionService';
import { CourierRepository } from '../../../../../../src/delivery/core/ports/CourierRepository';
import { OrderRepository } from '../../../../../../src/delivery/core/ports/OrderRepository';
import { UnitOfWork } from '../../../../../../src/delivery/core/ports/UnitOfWork';
import { OrderEventsDispatcher } from '../../../../../../src/delivery/core/application/events/OrderEventsDispatcher';

describe('AssignOrderHandler', () => {
  const order = () =>
    new Order(Uuid.generate(), Location.create(5, 5), Volume.create(3));
  let orders: { findOneCreatedForUpdate: jest.Mock; update: jest.Mock };
  let couriers: { findAllForUpdate: jest.Mock; update: jest.Mock };
  let handler: AssignOrderHandler;
  let dispatch: jest.Mock;

  beforeEach(() => {
    orders = {
      findOneCreatedForUpdate: jest.fn(),
      update: jest.fn().mockResolvedValue(undefined),
    };
    couriers = {
      findAllForUpdate: jest.fn(),
      update: jest.fn().mockResolvedValue(undefined),
    };
    dispatch = jest.fn().mockResolvedValue(undefined);
    const unitOfWork: UnitOfWork = {
      transaction: async (work) =>
        work({
          orders: orders as unknown as OrderRepository,
          couriers: couriers as unknown as CourierRepository,
        }),
    };
    handler = new AssignOrderHandler(
      unitOfWork,
      new OrderDistributionService(),
      { dispatch } as unknown as OrderEventsDispatcher,
    );
  });

  it('assigns one order to the nearest courier and saves both aggregates', async () => {
    const pending = order();
    const nearest = new Courier(Location.create(5, 4), 'Nearest');
    const other = new Courier(Location.create(1, 1), 'Other');
    orders.findOneCreatedForUpdate.mockResolvedValue(pending);
    couriers.findAllForUpdate.mockResolvedValue([other, nearest]);

    await handler.execute(new AssignOrderCommand());

    expect(pending.status).toBe(OrderStatus.Assigned);
    expect(nearest.assignments[0].orderId.equals(pending.id)).toBe(true);
    expect(orders.update).toHaveBeenCalledWith(pending);
    expect(couriers.update).toHaveBeenCalledWith(nearest);
    expect(other.assignments).toHaveLength(0);
    expect(dispatch).toHaveBeenCalledWith([
      expect.objectContaining({ type: 'OrderAssigned', orderId: pending.id }),
    ]);
  });

  it('reports when no created order exists without changing anything', async () => {
    orders.findOneCreatedForUpdate.mockResolvedValue(null);
    await expect(handler.execute(new AssignOrderCommand())).rejects.toThrow(
      NoCreatedOrderError,
    );
    expect(couriers.findAllForUpdate).toHaveBeenCalledTimes(1);
    expect(orders.update).not.toHaveBeenCalled();
    expect(couriers.update).not.toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('does not save when no courier is available', async () => {
    const pending = order();
    orders.findOneCreatedForUpdate.mockResolvedValue(pending);
    couriers.findAllForUpdate.mockResolvedValue([]);
    await expect(handler.execute(new AssignOrderCommand())).rejects.toThrow(
      NoAvailableCourierError,
    );
    expect(pending.status).toBe(OrderStatus.Created);
    expect(orders.update).not.toHaveBeenCalled();
    expect(couriers.update).not.toHaveBeenCalled();
  });

  it('propagates a save failure through the unit of work', async () => {
    orders.findOneCreatedForUpdate.mockResolvedValue(order());
    couriers.findAllForUpdate.mockResolvedValue([
      new Courier(Location.create(5, 5), 'Courier'),
    ]);
    const failure = new Error('database failure');
    couriers.update.mockRejectedValue(failure);
    await expect(handler.execute(new AssignOrderCommand())).rejects.toBe(
      failure,
    );
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('does not publish if committing the transaction fails', async () => {
    orders.findOneCreatedForUpdate.mockResolvedValue(order());
    couriers.findAllForUpdate.mockResolvedValue([
      new Courier(Location.create(5, 5), 'Courier'),
    ]);
    const failure = new Error('commit failed');
    const unitOfWork: UnitOfWork = {
      transaction: async (work) => {
        await work({
          orders: orders as unknown as OrderRepository,
          couriers: couriers as unknown as CourierRepository,
        });
        throw failure;
      },
    };
    handler = new AssignOrderHandler(
      unitOfWork,
      new OrderDistributionService(),
      { dispatch } as unknown as OrderEventsDispatcher,
    );
    await expect(handler.execute(new AssignOrderCommand())).rejects.toBe(
      failure,
    );
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('propagates a publication error after the transaction succeeds', async () => {
    orders.findOneCreatedForUpdate.mockResolvedValue(order());
    couriers.findAllForUpdate.mockResolvedValue([
      new Courier(Location.create(5, 5), 'Courier'),
    ]);
    const failure = new Error('Kafka unavailable');
    dispatch.mockRejectedValue(failure);
    await expect(handler.execute(new AssignOrderCommand())).rejects.toBe(
      failure,
    );
    expect(orders.update).toHaveBeenCalledTimes(1);
    expect(couriers.update).toHaveBeenCalledTimes(1);
  });
});
