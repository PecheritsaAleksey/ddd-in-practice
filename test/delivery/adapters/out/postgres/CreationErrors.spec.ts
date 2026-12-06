import { QueryFailedError, Repository } from 'typeorm';
import { Uuid } from '../../../../../src/common/Uuid';
import { TypeOrmCourierRepository } from '../../../../../src/delivery/adapters/out/postgres/TypeOrmCourierRepository';
import { TypeOrmOrderRepository } from '../../../../../src/delivery/adapters/out/postgres/TypeOrmOrderRepository';
import { CourierAlreadyExistsError } from '../../../../../src/delivery/core/application/errors/CourierAlreadyExistsError';
import { OrderAlreadyExistsError } from '../../../../../src/delivery/core/application/errors/OrderAlreadyExistsError';
import { Courier } from '../../../../../src/delivery/core/domain/model/courier/Courier';
import { Order } from '../../../../../src/delivery/core/domain/model/order/Order';
import { Location } from '../../../../../src/delivery/core/domain/model/Location';
import { Volume } from '../../../../../src/delivery/core/domain/model/Volume';

const uniqueViolation = (constraint: string) =>
  new QueryFailedError(
    'INSERT',
    [],
    Object.assign(new Error('duplicate'), { code: '23505', constraint }),
  );

describe('repository creation errors', () => {
  it('translates only the order primary key conflict', async () => {
    const insert = jest.fn();
    const repo = new TypeOrmOrderRepository({
      insert,
    } as unknown as Repository<Order>);
    const order = new Order(
      Uuid.generate(),
      Location.create(1, 1),
      Volume.create(1),
    );
    insert.mockRejectedValueOnce(
      uniqueViolation('PK_710e2d4957aa5878dfe94e4ac2f'),
    );
    await expect(repo.add(order)).rejects.toBeInstanceOf(
      OrderAlreadyExistsError,
    );

    const unrelated = uniqueViolation('another_constraint');
    insert.mockRejectedValueOnce(unrelated);
    await expect(repo.add(order)).rejects.toBe(unrelated);
  });

  it('translates courier identity conflicts and preserves unrelated errors', async () => {
    const insert = jest.fn().mockResolvedValue(undefined);
    const save = jest.fn();
    const manager = { getRepository: () => ({ insert, save }) };
    const records = {
      manager: {
        transaction: (work: (value: typeof manager) => Promise<void>) =>
          work(manager),
      },
    };
    const repo = new TypeOrmCourierRepository(
      records as unknown as Repository<Courier>,
    );
    const courier = new Courier(Location.create(1, 1), 'Anna');
    insert.mockRejectedValueOnce(
      uniqueViolation('PK_141c3ed6f70beb9ddf4ab4a0e86'),
    );
    await expect(repo.add(courier)).rejects.toBeInstanceOf(
      CourierAlreadyExistsError,
    );
    const unrelated = uniqueViolation('UQ_41570990ff8a6d347775211a241');
    save.mockRejectedValueOnce(unrelated);
    await expect(repo.add(courier)).rejects.toBe(unrelated);
  });
});
