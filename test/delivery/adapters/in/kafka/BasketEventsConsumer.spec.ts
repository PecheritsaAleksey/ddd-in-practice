import { Consumer, EachMessagePayload } from 'kafkajs';
import { BasketEventsConsumer } from '../../../../../src/delivery/adapters/in/kafka/BasketEventsConsumer';
import { BasketConfirmedIntegrationEvent } from '../../../../../src/delivery/adapters/in/kafka/generated/basket_events';
import { CreateOrderCommand } from '../../../../../src/delivery/core/application/commands/create-order/CreateOrderCommand';
import { CreateOrderHandler } from '../../../../../src/delivery/core/application/commands/create-order/CreateOrderHandler';
import { OrderAlreadyExistsError } from '../../../../../src/delivery/core/application/errors/OrderAlreadyExistsError';

describe('BasketEventsConsumer', () => {
  const basketId = 'a5113d93-7876-489f-a1ea-83f9fbeea906';
  const actualBytes = Buffer.from(
    'CiRhNTExM2Q5My03ODc2LTQ4OWYtYTFlYS04M2Y5ZmJlZWE5MDYSMwoM0KDQvtGB0YHQuNGPEgzQnNC+0YHQutCy0LAaDNCb0LXQvdC40L3QsCICMTEqAzEwNhplCiQ4ZTBiZDEyOS0yZDRlLTRkNzQtYTQ4Ny0xYzNmMDVjNzY4NTcSJDcwNGY3MDA2LTIyNGUtNGFlMC1iMDU3LTE0ZTcxNTI4OGVkNxoM0KLQvtCy0LDRgCAxIc3MzMzMxolAKAciBAgPEBEoCQ==',
    'base64',
  );
  let execute: jest.Mock;
  let client: {
    connect: jest.Mock;
    subscribe: jest.Mock;
    run: jest.Mock;
    disconnect: jest.Mock;
  };
  let consumer: BasketEventsConsumer;
  const payload = (
    value: Buffer | null,
    eventType: string | undefined = 'BasketConfirmedIntegrationEvent',
  ) =>
    ({
      message: {
        value,
        headers:
          eventType === undefined ? {} : { event_type: Buffer.from(eventType) },
      },
    }) as EachMessagePayload;

  beforeEach(() => {
    execute = jest.fn().mockResolvedValue(undefined);
    client = {
      connect: jest.fn().mockResolvedValue(undefined),
      subscribe: jest.fn().mockResolvedValue(undefined),
      run: jest.fn().mockResolvedValue(undefined),
      disconnect: jest.fn().mockResolvedValue(undefined),
    };
    consumer = new BasketEventsConsumer(
      client as unknown as Consumer,
      { execute } as unknown as CreateOrderHandler,
    );
  });

  it('subscribes on startup and disconnects on shutdown', async () => {
    await consumer.onApplicationBootstrap();
    expect(client.connect).toHaveBeenCalledTimes(1);
    expect(client.subscribe).toHaveBeenCalledWith({
      topic: 'basket.events',
      fromBeginning: false,
    });
    expect(client.run).toHaveBeenCalledWith({
      eachMessage: expect.any(Function),
    });
    await consumer.onModuleDestroy();
    expect(client.disconnect).toHaveBeenCalledTimes(1);
  });

  it('decodes an actual Fake Basket record and sends its data to the use case', async () => {
    await consumer.handleMessage(payload(actualBytes));
    expect(execute).toHaveBeenCalledWith(
      new CreateOrderCommand(
        basketId,
        'Россия',
        'Москва',
        'Ленина',
        '11',
        '106',
        9,
      ),
    );
  });

  it('ignores a different event type', async () => {
    await consumer.handleMessage(payload(null, 'OtherEvent'));
    expect(execute).not.toHaveBeenCalled();
  });

  it('accepts a repeated event after the order already exists', async () => {
    execute.mockRejectedValue(new OrderAlreadyExistsError());
    await expect(
      consumer.handleMessage(payload(actualBytes)),
    ).resolves.toBeUndefined();
  });

  it('propagates Geo or database errors so the message can be retried', async () => {
    const error = new Error('Geo unavailable');
    execute.mockRejectedValue(error);
    await expect(consumer.handleMessage(payload(actualBytes))).rejects.toBe(
      error,
    );
  });

  it('rejects events without an address', async () => {
    const value = BasketConfirmedIntegrationEvent.encode(
      BasketConfirmedIntegrationEvent.fromPartial({ basketId, volume: 1 }),
    ).finish();
    await expect(
      consumer.handleMessage(payload(Buffer.from(value))),
    ).rejects.toThrow('address is missing');
    expect(execute).not.toHaveBeenCalled();
  });

  it('rejects a missing payload and malformed protobuf', async () => {
    await expect(consumer.handleMessage(payload(null))).rejects.toThrow(
      'value is missing',
    );
    await expect(
      consumer.handleMessage(payload(Buffer.from([0xff]))),
    ).rejects.toThrow();
    expect(execute).not.toHaveBeenCalled();
  });

  it('rejects a missing event type', async () => {
    const data = payload(actualBytes);
    data.message.headers = {};
    await expect(consumer.handleMessage(data)).rejects.toThrow(
      'event_type header is missing',
    );
  });
});
