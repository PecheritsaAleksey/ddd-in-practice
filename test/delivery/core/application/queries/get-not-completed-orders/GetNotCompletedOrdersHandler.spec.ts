import { DataSource } from 'typeorm';
import { GetNotCompletedOrdersHandler } from '../../../../../../src/delivery/core/application/queries/get-not-completed-orders/GetNotCompletedOrdersHandler';
import { GetNotCompletedOrdersQuery } from '../../../../../../src/delivery/core/application/queries/get-not-completed-orders/GetNotCompletedOrdersQuery';
import { OrderStatus } from '../../../../../../src/delivery/core/domain/model/order/OrderStatus';

describe('GetNotCompletedOrdersHandler', () => {
  it('returns order DTOs and queries only created and assigned statuses', async () => {
    const query = jest.fn().mockResolvedValue([
      { id: 'id-1', x: 1, y: 2 },
      { id: 'id-2', x: 9, y: 10 },
    ]);
    const handler = new GetNotCompletedOrdersHandler({
      query,
    } as unknown as DataSource);

    await expect(
      handler.execute(new GetNotCompletedOrdersQuery()),
    ).resolves.toEqual([
      { id: 'id-1', location: { x: 1, y: 2 } },
      { id: 'id-2', location: { x: 9, y: 10 } },
    ]);
    expect(query).toHaveBeenCalledWith(expect.any(String), [
      OrderStatus.Created,
      OrderStatus.Assigned,
    ]);
  });

  it('returns an empty list when no orders match', async () => {
    const handler = new GetNotCompletedOrdersHandler({
      query: jest.fn().mockResolvedValue([]),
    } as unknown as DataSource);
    await expect(
      handler.execute(new GetNotCompletedOrdersQuery()),
    ).resolves.toEqual([]);
  });
});
