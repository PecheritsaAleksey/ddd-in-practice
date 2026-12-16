import { Producer } from 'kafkajs';
import { Uuid } from '../../../../../src/common/Uuid';
import { KafkaOrderEventPublisher } from '../../../../../src/delivery/adapters/out/kafka/KafkaOrderEventPublisher';
import {
  OrderAssignedIntegrationEvent,
  OrderCompletedIntegrationEvent,
} from '../../../../../src/delivery/adapters/out/kafka/generated/order_events';

describe('KafkaOrderEventPublisher', () => {
  const orderId = Uuid.create('550e8400-e29b-41d4-a716-446655440000');
  let producer: { connect: jest.Mock; send: jest.Mock; disconnect: jest.Mock };
  let publisher: KafkaOrderEventPublisher;

  beforeEach(() => {
    producer = {
      connect: jest.fn().mockResolvedValue(undefined),
      send: jest.fn().mockResolvedValue([]),
      disconnect: jest.fn().mockResolvedValue(undefined),
    };
    publisher = new KafkaOrderEventPublisher(producer as unknown as Producer);
  });

  it('connects at startup and disconnects on shutdown', async () => {
    await publisher.onApplicationBootstrap();
    await publisher.onModuleDestroy();
    expect(producer.connect).toHaveBeenCalledTimes(1);
    expect(producer.disconnect).toHaveBeenCalledTimes(1);
  });

  it.each([
    [
      'assigned',
      'OrderAssignedIntegrationEvent',
      OrderAssignedIntegrationEvent,
    ],
    [
      'completed',
      'OrderCompletedIntegrationEvent',
      OrderCompletedIntegrationEvent,
    ],
  ] as const)(
    'publishes the %s event as protobuf',
    async (kind, eventType, codec) => {
      if (kind === 'assigned') await publisher.publishAssigned(orderId);
      else await publisher.publishCompleted(orderId);

      const request = producer.send.mock.calls[0][0];
      expect(request.topic).toBe('order.events');
      expect(request.messages).toHaveLength(1);
      const message = request.messages[0];
      expect(message.key).toBe(orderId.toString());
      expect(codec.decode(message.value)).toEqual({
        orderId: orderId.toString(),
      });
      expect(message.headers).toEqual({
        event_id: expect.any(String),
        event_type: eventType,
        occurred_at: expect.any(String),
        json: JSON.stringify({ orderId: orderId.toString() }),
      });
    },
  );

  it('propagates Kafka failures', async () => {
    const error = new Error('Kafka unavailable');
    producer.send.mockRejectedValue(error);
    await expect(publisher.publishCompleted(orderId)).rejects.toBe(error);
  });
});
