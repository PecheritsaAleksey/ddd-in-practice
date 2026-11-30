import { DataSource } from 'typeorm';
import { GetAllCouriersHandler } from '../../../../../../src/delivery/core/application/queries/get-all-couriers/GetAllCouriersHandler';
import { GetAllCouriersQuery } from '../../../../../../src/delivery/core/application/queries/get-all-couriers/GetAllCouriersQuery';

describe('GetAllCouriersHandler', () => {
  it('returns a DTO for each row from the database', async () => {
    const query = jest.fn().mockResolvedValue([
      { id: 'id-1', name: 'Anna', x: 1, y: 2 },
      { id: 'id-2', name: 'Boris', x: 10, y: 9 },
    ]);
    const handler = new GetAllCouriersHandler({
      query,
    } as unknown as DataSource);

    await expect(handler.execute(new GetAllCouriersQuery())).resolves.toEqual([
      { id: 'id-1', name: 'Anna', location: { x: 1, y: 2 } },
      { id: 'id-2', name: 'Boris', location: { x: 10, y: 9 } },
    ]);
  });

  it('returns an empty list if there are no couriers', async () => {
    const query = jest.fn().mockResolvedValue([]);
    const handler = new GetAllCouriersHandler({
      query,
    } as unknown as DataSource);

    await expect(handler.execute(new GetAllCouriersQuery())).resolves.toEqual(
      [],
    );
  });
});
