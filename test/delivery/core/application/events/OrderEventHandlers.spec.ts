import { Uuid } from '../../../../../src/common/Uuid';
import { OrderAssignedHandler } from '../../../../../src/delivery/core/application/events/OrderAssignedHandler';
import { OrderCompletedHandler } from '../../../../../src/delivery/core/application/events/OrderCompletedHandler';
import { OrderAssigned } from '../../../../../src/delivery/core/domain/events/OrderAssigned';
import { OrderCompleted } from '../../../../../src/delivery/core/domain/events/OrderCompleted';
import { OrderEventsDispatcher } from '../../../../../src/delivery/core/application/events/OrderEventsDispatcher';

describe('order domain event handlers', () => {
  const orderId = Uuid.create('550e8400-e29b-41d4-a716-446655440000');
  let publisher: { publishAssigned: jest.Mock; publishCompleted: jest.Mock };

  beforeEach(() => {
    publisher = {
      publishAssigned: jest.fn().mockResolvedValue(undefined),
      publishCompleted: jest.fn().mockResolvedValue(undefined),
    };
  });

  it('passes an assigned order id to the publishing port', async () => {
    await new OrderAssignedHandler(publisher).handle(
      new OrderAssigned(orderId),
    );
    expect(publisher.publishAssigned).toHaveBeenCalledWith(orderId);
    expect(publisher.publishCompleted).not.toHaveBeenCalled();
  });

  it('passes a completed order id to the publishing port', async () => {
    await new OrderCompletedHandler(publisher).handle(
      new OrderCompleted(orderId),
    );
    expect(publisher.publishCompleted).toHaveBeenCalledWith(orderId);
    expect(publisher.publishAssigned).not.toHaveBeenCalled();
  });

  it('dispatches both domain event types in order', async () => {
    const calls: string[] = [];
    publisher.publishAssigned.mockImplementation(async () => {
      calls.push('assigned');
    });
    publisher.publishCompleted.mockImplementation(async () => {
      calls.push('completed');
    });
    const dispatcher = new OrderEventsDispatcher(
      new OrderAssignedHandler(publisher),
      new OrderCompletedHandler(publisher),
    );
    await dispatcher.dispatch([
      new OrderAssigned(orderId),
      new OrderCompleted(orderId),
    ]);
    expect(calls).toEqual(['assigned', 'completed']);
  });

  it('rejects unknown domain events', async () => {
    const dispatcher = new OrderEventsDispatcher(
      new OrderAssignedHandler(publisher),
      new OrderCompletedHandler(publisher),
    );
    await expect(dispatcher.dispatch([{ type: 'Unknown' }])).rejects.toThrow(
      'Unknown domain event: Unknown',
    );
    expect(publisher.publishAssigned).not.toHaveBeenCalled();
    expect(publisher.publishCompleted).not.toHaveBeenCalled();
  });

  it.each(['assigned', 'completed'] as const)(
    'propagates %s publication failure',
    async (kind) => {
      const error = new Error('publishing failed');
      if (kind === 'assigned') {
        publisher.publishAssigned.mockRejectedValue(error);
        await expect(
          new OrderAssignedHandler(publisher).handle(
            new OrderAssigned(orderId),
          ),
        ).rejects.toBe(error);
      } else {
        publisher.publishCompleted.mockRejectedValue(error);
        await expect(
          new OrderCompletedHandler(publisher).handle(
            new OrderCompleted(orderId),
          ),
        ).rejects.toBe(error);
      }
    },
  );
});
