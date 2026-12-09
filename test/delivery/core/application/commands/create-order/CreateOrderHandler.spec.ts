import { CreateOrderCommand } from '../../../../../../src/delivery/core/application/commands/create-order/CreateOrderCommand';
import { CreateOrderHandler } from '../../../../../../src/delivery/core/application/commands/create-order/CreateOrderHandler';
import { Location } from '../../../../../../src/delivery/core/domain/model/Location';
import { Order } from '../../../../../../src/delivery/core/domain/model/order/Order';
import { OrderStatus } from '../../../../../../src/delivery/core/domain/model/order/OrderStatus';
import { OrderRepository } from '../../../../../../src/delivery/core/ports/OrderRepository';

describe('CreateOrderHandler', () => {
  const orderId = '550e8400-e29b-41d4-a716-446655440000';
  const command = (id = orderId, volume = 5) =>
    new CreateOrderCommand(id, 'Russia', 'Moscow', 'Street', '1', '2', volume);
  let add: jest.Mock;
  let getLocation: jest.Mock;
  let handler: CreateOrderHandler;

  beforeEach(() => {
    add = jest.fn().mockResolvedValue(undefined);
    getLocation = jest.fn().mockResolvedValue(Location.create(6, 6));
    handler = new CreateOrderHandler({ add } as unknown as OrderRepository, {
      getLocation,
    });
  });

  it('creates and saves an order with the supplied id and volume', async () => {
    await handler.execute(command());

    expect(add).toHaveBeenCalledTimes(1);
    const order = add.mock.calls[0][0] as Order;
    expect(order).toBeInstanceOf(Order);
    expect(order.id.toString()).toBe(orderId);
    expect(order.volume.value).toBe(5);
    expect(order.status).toBe(OrderStatus.Created);
    expect(order.location.equals(Location.create(6, 6))).toBe(true);
    expect(getLocation).toHaveBeenCalledWith({
      country: 'Russia',
      city: 'Moscow',
      street: 'Street',
      house: '1',
      apartment: '2',
    });
  });

  it.each([
    ['invalid-id', 5],
    [orderId, -1],
    [orderId, 21],
  ])('does not save an order with invalid id or volume', async (id, volume) => {
    await expect(handler.execute(command(id, volume))).rejects.toThrow();
    expect(add).not.toHaveBeenCalled();
    expect(getLocation).not.toHaveBeenCalled();
  });

  it.each(['country', 'city', 'street', 'house', 'apartment'] as const)(
    'rejects a missing or blank %s before saving',
    (field) => {
      for (const invalid of ['', '   ', null, undefined, 123]) {
        const address = {
          country: 'Russia',
          city: 'Moscow',
          street: 'Street',
          house: '1',
          apartment: '2',
          [field]: invalid,
        };
        expect(() => {
          const invalidCommand = new CreateOrderCommand(
            orderId,
            address.country as string,
            address.city as string,
            address.street as string,
            address.house as string,
            address.apartment as string,
            5,
          );
          void handler.execute(invalidCommand);
        }).toThrow(`${field} is required`);
        expect(add).not.toHaveBeenCalled();
      }
    },
  );

  it('propagates errors when saving the order fails', async () => {
    const error = new Error('database unavailable');
    add.mockRejectedValue(error);
    await expect(handler.execute(command())).rejects.toBe(error);
  });

  it('does not save the order if Geo fails', async () => {
    const error = new Error('Geo unavailable');
    getLocation.mockRejectedValue(error);
    await expect(handler.execute(command())).rejects.toBe(error);
    expect(add).not.toHaveBeenCalled();
  });
});
