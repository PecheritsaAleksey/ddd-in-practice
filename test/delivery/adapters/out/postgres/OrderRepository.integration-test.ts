import { DataSource, DataSourceOptions, QueryRunner } from 'typeorm';
import { Uuid } from '../../../../../src/common/Uuid';
import { TypeOrmOrderRepository } from '../../../../../src/delivery/adapters/out/postgres/TypeOrmOrderRepository';
import { postgresOptions } from '../../../../../src/delivery/adapters/out/postgres/postgres.config';
import { Location } from '../../../../../src/delivery/core/domain/model/Location';
import { Volume } from '../../../../../src/delivery/core/domain/model/Volume';
import { Order } from '../../../../../src/delivery/core/domain/model/order/Order';
import { OrderStatus } from '../../../../../src/delivery/core/domain/model/order/OrderStatus';
import { CreateOrderCommand } from '../../../../../src/delivery/core/application/commands/create-order/CreateOrderCommand';
import { CreateOrderHandler } from '../../../../../src/delivery/core/application/commands/create-order/CreateOrderHandler';
import { GetNotCompletedOrdersHandler } from '../../../../../src/delivery/core/application/queries/get-not-completed-orders/GetNotCompletedOrdersHandler';
import { GetNotCompletedOrdersQuery } from '../../../../../src/delivery/core/application/queries/get-not-completed-orders/GetNotCompletedOrdersQuery';

describe('Order restoration with PostgreSQL', () => {
  let dataSource: DataSource;
  let runner: QueryRunner;
  let repository: TypeOrmOrderRepository;

  beforeAll(async () => {
    dataSource = new DataSource(postgresOptions as DataSourceOptions);
    await dataSource.initialize();
    runner = dataSource.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    await runner.query(`CREATE TEMP TABLE orders (
      id uuid PRIMARY KEY, x integer NOT NULL, y integer NOT NULL,
      volume integer NOT NULL, status varchar(20) NOT NULL,
      created_at timestamptz NOT NULL DEFAULT statement_timestamp()
    ) ON COMMIT DROP`);
    repository = new TypeOrmOrderRepository(
      runner.manager.getRepository(Order),
    );
  });

  it('selects the earliest created order and breaks timestamp ties by id', async () => {
    const first = '00000000-0000-4000-8000-000000000001';
    const tied = '00000000-0000-4000-8000-000000000002';
    const later = '00000000-0000-4000-8000-000000000003';
    const assigned = '00000000-0000-4000-8000-000000000004';
    await runner.query(
      `INSERT INTO orders (id, x, y, volume, status, created_at) VALUES
        ($1, 1, 1, 1, 'Created', '2000-01-01T00:00:00Z'),
        ($2, 1, 1, 1, 'Created', '2000-01-01T00:00:00Z'),
        ($3, 1, 1, 1, 'Created', '2000-01-02T00:00:00Z'),
        ($4, 1, 1, 1, 'Assigned', '1999-01-01T00:00:00Z')`,
      [tied, first, later, assigned],
    );

    expect((await repository.findOneCreated())?.id.toString()).toBe(first);
    await runner.query('DELETE FROM orders WHERE id = $1', [first]);
    expect((await repository.findOneCreated())?.id.toString()).toBe(tied);
    await runner.query('DELETE FROM orders WHERE id = $1', [tied]);
    expect((await repository.findOneCreated())?.id.toString()).toBe(later);
    await runner.query('DELETE FROM orders WHERE id = ANY($1::uuid[])', [
      [later, assigned],
    ]);
  });

  afterAll(async () => {
    if (runner?.isTransactionActive) await runner.rollbackTransaction();
    if (runner && !runner.isReleased) await runner.release();
    if (dataSource?.isInitialized) await dataSource.destroy();
  });

  it('creates and persists an order through the command handler', async () => {
    const id = Uuid.generate();
    const handler = new CreateOrderHandler(repository, {
      getLocation: async () => Location.create(6, 6),
    });
    await handler.execute(
      new CreateOrderCommand(
        id.toString(),
        'Russia',
        'Moscow',
        'Street',
        '1',
        '2',
        5,
      ),
    );

    const saved = await repository.findById(id);
    expect(saved?.id.equals(id)).toBe(true);
    expect(saved?.status).toBe(OrderStatus.Created);
    expect(saved?.volume.value).toBe(5);
    expect(saved?.location.equals(Location.create(6, 6))).toBe(true);
  });

  it('records domain events for a restored order without persisting the event list', async () => {
    const order = new Order(
      Uuid.generate(),
      Location.create(2, 3),
      Volume.create(5),
    );
    await repository.add(order);
    const restored = await repository.findById(order.id);
    expect(restored).not.toBeNull();
    expect(restored!.pullDomainEvents()).toEqual([]);
    restored!.assign();
    await repository.update(restored!);
    expect(restored!.pullDomainEvents()).toEqual([
      expect.objectContaining({ type: 'OrderAssigned', orderId: order.id }),
    ]);
    const reloaded = await repository.findById(order.id);
    expect(reloaded?.status).toBe(OrderStatus.Assigned);
    expect(reloaded?.pullDomainEvents()).toEqual([]);
  });

  it('returns created and assigned orders but excludes completed orders', async () => {
    const created = new Order(
      Uuid.generate(),
      Location.create(1, 2),
      Volume.create(1),
    );
    const assigned = new Order(
      Uuid.generate(),
      Location.create(3, 4),
      Volume.create(2),
    );
    const completed = new Order(
      Uuid.generate(),
      Location.create(5, 6),
      Volume.create(3),
    );
    assigned.assign();
    completed.assign();
    completed.complete();
    await repository.add(created);
    await repository.add(assigned);
    await repository.add(completed);

    const handler = new GetNotCompletedOrdersHandler({
      query: (sql: string, parameters: unknown[]) =>
        runner.query(sql, parameters),
    } as unknown as DataSource);
    const result = await handler.execute(new GetNotCompletedOrdersQuery());

    expect(result).toEqual(
      expect.arrayContaining([
        { id: created.id.toString(), location: { x: 1, y: 2 } },
        { id: assigned.id.toString(), location: { x: 3, y: 4 } },
      ]),
    );
    expect(result.some((item) => item.id === completed.id.toString())).toBe(
      false,
    );
  });

  it.each([OrderStatus.Created, OrderStatus.Assigned, OrderStatus.Completed])(
    'restores an order in %s status with working value objects',
    async (status) => {
      const id = Uuid.generate();
      const order = new Order(id, Location.create(2, 3), Volume.create(5));
      if (status !== OrderStatus.Created) order.assign();
      if (status === OrderStatus.Completed) order.complete();

      await repository.add(order);
      const restored = await repository.findById(id);

      expect(restored).toBeInstanceOf(Order);
      expect(restored).not.toBe(order);
      expect(restored?.id.equals(id)).toBe(true);
      expect(restored?.location.distanceTo(Location.create(4, 6))).toBe(5);
      expect(restored?.volume.equals(Volume.create(5))).toBe(true);
      expect(restored?.status).toBe(status);
      if (status === OrderStatus.Completed) {
        expect(() => restored?.assign()).toThrow();
      }
    },
  );

  it.each([
    [0, 3, 5, 'Created'],
    [2, 11, 5, 'Created'],
    [2, 3, 21, 'Created'],
    [2, 3, 5, 'Unknown'],
  ])(
    'rejects invalid persisted data (%s, %s, %s, %s)',
    async (x, y, volume, status) => {
      const id = Uuid.generate();
      await runner.query(
        'INSERT INTO orders (id, x, y, volume, status) VALUES ($1, $2, $3, $4, $5)',
        [id.toString(), x, y, volume, status],
      );

      await expect(repository.findById(id)).rejects.toThrow();
    },
  );
});
