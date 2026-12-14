import { Uuid } from '../../../../../../src/common/Uuid';
import { CompleteOrderCommand } from '../../../../../../src/delivery/core/application/commands/complete-order/CompleteOrderCommand';
import { CompleteOrderHandler } from '../../../../../../src/delivery/core/application/commands/complete-order/CompleteOrderHandler';
import { CourierNotFoundError } from '../../../../../../src/delivery/core/application/errors/CourierNotFoundError';
import { OrderNotFoundError } from '../../../../../../src/delivery/core/application/errors/OrderNotFoundError';
import { AssignmentStatus } from '../../../../../../src/delivery/core/domain/model/AssignmentStatus';
import { Location } from '../../../../../../src/delivery/core/domain/model/Location';
import { Volume } from '../../../../../../src/delivery/core/domain/model/Volume';
import { Courier } from '../../../../../../src/delivery/core/domain/model/courier/Courier';
import { Order } from '../../../../../../src/delivery/core/domain/model/order/Order';
import { OrderStatus } from '../../../../../../src/delivery/core/domain/model/order/OrderStatus';
import { CourierRepository } from '../../../../../../src/delivery/core/ports/CourierRepository';
import { OrderRepository } from '../../../../../../src/delivery/core/ports/OrderRepository';
import { UnitOfWork } from '../../../../../../src/delivery/core/ports/UnitOfWork';
import { OrderEventsDispatcher } from '../../../../../../src/delivery/core/application/events/OrderEventsDispatcher';

describe('CompleteOrderHandler', () => {
  let order: Order;
  let courier: Courier;
  let orders: { findById: jest.Mock; update: jest.Mock };
  let couriers: { findByIdForUpdate: jest.Mock; update: jest.Mock };
  let handler: CompleteOrderHandler;
  let dispatch: jest.Mock;

  beforeEach(() => {
    order = new Order(Uuid.generate(), Location.create(2, 3), Volume.create(5));
    courier = new Courier(Location.create(2, 2), 'Anna');
    courier.addAssignment(order);
    order.assign();
    order.pullDomainEvents();
    orders = {
      findById: jest.fn().mockResolvedValue(order),
      update: jest.fn().mockResolvedValue(undefined),
    };
    couriers = {
      findByIdForUpdate: jest.fn().mockResolvedValue(courier),
      update: jest.fn().mockResolvedValue(undefined),
    };
    const unitOfWork: UnitOfWork = {
      transaction: async (work) =>
        work({
          orders: orders as unknown as OrderRepository,
          couriers: couriers as unknown as CourierRepository,
        }),
    };
    dispatch = jest.fn().mockResolvedValue(undefined);
    handler = new CompleteOrderHandler(unitOfWork, {
      dispatch,
    } as unknown as OrderEventsDispatcher);
  });

  const command = () =>
    new CompleteOrderCommand(courier.id.toString(), order.id.toString());

  it('completes and saves both the assignment and order', async () => {
    await handler.execute(command());
    expect(courier.assignments[0].status).toBe(AssignmentStatus.Completed);
    expect(order.status).toBe(OrderStatus.Completed);
    expect(couriers.update).toHaveBeenCalledWith(courier);
    expect(orders.update).toHaveBeenCalledWith(order);
    expect(dispatch).toHaveBeenCalledWith([
      expect.objectContaining({ type: 'OrderCompleted', orderId: order.id }),
    ]);
  });

  it('reports a missing courier without saving', async () => {
    couriers.findByIdForUpdate.mockResolvedValue(null);
    await expect(handler.execute(command())).rejects.toThrow(
      CourierNotFoundError,
    );
    expect(orders.findById).not.toHaveBeenCalled();
    expect(couriers.update).not.toHaveBeenCalled();
    expect(orders.update).not.toHaveBeenCalled();
  });

  it('reports a missing order without saving', async () => {
    orders.findById.mockResolvedValue(null);
    await expect(handler.execute(command())).rejects.toThrow(
      OrderNotFoundError,
    );
    expect(courier.assignments[0].status).toBe(AssignmentStatus.Assigned);
    expect(couriers.update).not.toHaveBeenCalled();
    expect(orders.update).not.toHaveBeenCalled();
  });

  it('rejects a distant courier without saving', async () => {
    courier.moveTowards(Location.create(1, 2));
    await expect(handler.execute(command())).rejects.toThrow(
      'Courier is too far away',
    );
    expect(order.status).toBe(OrderStatus.Assigned);
    expect(couriers.update).not.toHaveBeenCalled();
    expect(orders.update).not.toHaveBeenCalled();
  });

  it('rejects an order not assigned to this courier', async () => {
    couriers.findByIdForUpdate.mockResolvedValue(
      new Courier(Location.create(2, 2), 'Other'),
    );
    await expect(handler.execute(command())).rejects.toThrow(
      'Assignment not found',
    );
    expect(couriers.update).not.toHaveBeenCalled();
    expect(orders.update).not.toHaveBeenCalled();
  });

  it('does not save if the order is still in Created status', async () => {
    const createdOrder = new Order(order.id, order.location, order.volume);
    orders.findById.mockResolvedValue(createdOrder);
    await expect(handler.execute(command())).rejects.toThrow(
      'Cannot change status from Created to Completed',
    );
    expect(createdOrder.status).toBe(OrderStatus.Created);
    expect(couriers.update).not.toHaveBeenCalled();
    expect(orders.update).not.toHaveBeenCalled();
  });

  it('rejects invalid identifiers before using the repositories', async () => {
    await expect(
      handler.execute(new CompleteOrderCommand('invalid', order.id.toString())),
    ).rejects.toThrow();
    await expect(
      handler.execute(
        new CompleteOrderCommand(courier.id.toString(), 'invalid'),
      ),
    ).rejects.toThrow();
    expect(couriers.findByIdForUpdate).not.toHaveBeenCalled();
    expect(orders.findById).not.toHaveBeenCalled();
  });

  it('propagates save errors', async () => {
    const error = new Error('database unavailable');
    orders.update.mockRejectedValue(error);
    await expect(handler.execute(command())).rejects.toBe(error);
    expect(dispatch).not.toHaveBeenCalled();
  });
});
