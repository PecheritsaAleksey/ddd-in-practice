import { Uuid } from '../../../../../src/common/Uuid';
import { Location } from '../../../../../src/delivery/core/domain/model/Location';
import { Volume } from '../../../../../src/delivery/core/domain/model/Volume';
import { Order } from '../../../../../src/delivery/core/domain/model/order/Order';
import { OrderStatus } from '../../../../../src/delivery/core/domain/model/order/OrderStatus';
import { OrderAssigned } from '../../../../../src/delivery/core/domain/events/OrderAssigned';
import { OrderCompleted } from '../../../../../src/delivery/core/domain/events/OrderCompleted';

describe('Order', () => {
  const id = Uuid.create('550e8400-e29b-41d4-a716-446655440000');
  const location = Location.create(2, 3);
  const volume = Volume.create(5);

  it('preserves the provided values and starts in Created status', () => {
    const order = new Order(id, location, volume);

    expect(order.id.equals(id)).toBe(true);
    expect(order.location.equals(location)).toBe(true);
    expect(order.volume).toBe(volume);
    expect(order.status).toBe(OrderStatus.Created);
  });

  it.each([null, undefined, {}])('rejects an invalid id: %p', (invalid) => {
    expect(() => new Order(invalid as Uuid, location, volume)).toThrow();
  });

  it.each([null, undefined, {}])(
    'rejects an invalid location: %p',
    (invalid) => {
      expect(() => new Order(id, invalid as Location, volume)).toThrow();
    },
  );

  it.each([null, undefined, {}])('rejects an invalid volume: %p', (invalid) => {
    expect(() => new Order(id, location, invalid as Volume)).toThrow();
  });

  it('allows Created to Assigned to Completed', () => {
    const order = new Order(id, location, volume);

    order.assign();
    expect(order.status).toBe(OrderStatus.Assigned);
    order.complete();
    expect(order.status).toBe(OrderStatus.Completed);
  });

  it('records events only for real transitions in their original order', () => {
    const order = new Order(id, location, volume);
    expect(order.pullDomainEvents()).toEqual([]);
    order.assign();
    order.assign();
    order.complete();
    order.complete();
    const events = order.pullDomainEvents();
    expect(events).toHaveLength(2);
    expect(events[0]).toBeInstanceOf(OrderAssigned);
    expect(events[1]).toBeInstanceOf(OrderCompleted);
    expect(events).toEqual([new OrderAssigned(id), new OrderCompleted(id)]);
    expect(order.pullDomainEvents()).toEqual([]);
  });

  it('does not record an event when completion is rejected', () => {
    const order = new Order(id, location, volume);
    expect(() => order.complete()).toThrow();
    expect(order.pullDomainEvents()).toEqual([]);
  });

  it('does not record an event when reassigning a completed order is rejected', () => {
    const order = new Order(id, location, volume);
    order.assign();
    order.complete();
    order.pullDomainEvents();
    expect(() => order.assign()).toThrow();
    expect(order.pullDomainEvents()).toEqual([]);
  });

  it('rejects completion before assignment without changing status', () => {
    const order = new Order(id, location, volume);

    expect(() => order.complete()).toThrow();
    expect(order.status).toBe(OrderStatus.Created);
  });

  it('allows repeating assignment without changing status', () => {
    const order = new Order(id, location, volume);
    order.assign();

    expect(() => order.assign()).not.toThrow();
    expect(order.status).toBe(OrderStatus.Assigned);
  });

  it('rejects assigning a completed order', () => {
    const order = new Order(id, location, volume);
    order.assign();
    order.complete();

    expect(() => order.assign()).toThrow();
    expect(order.status).toBe(OrderStatus.Completed);
  });

  it('allows repeating completion without changing status', () => {
    const order = new Order(id, location, volume);
    order.assign();
    order.complete();

    expect(() => order.complete()).not.toThrow();
    expect(order.status).toBe(OrderStatus.Completed);
  });
});
