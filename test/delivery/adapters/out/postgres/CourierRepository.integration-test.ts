import { OrderEventsDispatcher } from '../../../../../src/delivery/core/application/events/OrderEventsDispatcher';
import { DataSource, DataSourceOptions, QueryRunner } from 'typeorm';
import { Uuid } from '../../../../../src/common/Uuid';
import { postgresOptions } from '../../../../../src/delivery/adapters/out/postgres/postgres.config';
import { TypeOrmCourierRepository } from '../../../../../src/delivery/adapters/out/postgres/TypeOrmCourierRepository';
import { TypeOrmUnitOfWork } from '../../../../../src/delivery/adapters/out/postgres/TypeOrmUnitOfWork';
import { TypeOrmOrderRepository } from '../../../../../src/delivery/adapters/out/postgres/TypeOrmOrderRepository';
import { AssignmentStatus } from '../../../../../src/delivery/core/domain/model/AssignmentStatus';
import { Location } from '../../../../../src/delivery/core/domain/model/Location';
import { Volume } from '../../../../../src/delivery/core/domain/model/Volume';
import { Courier } from '../../../../../src/delivery/core/domain/model/courier/Courier';
import { Order } from '../../../../../src/delivery/core/domain/model/order/Order';
import { OrderStatus } from '../../../../../src/delivery/core/domain/model/order/OrderStatus';
import { GetAllCouriersHandler } from '../../../../../src/delivery/core/application/queries/get-all-couriers/GetAllCouriersHandler';
import { GetAllCouriersQuery } from '../../../../../src/delivery/core/application/queries/get-all-couriers/GetAllCouriersQuery';
import { CreateCourierCommand } from '../../../../../src/delivery/core/application/commands/create-courier/CreateCourierCommand';
import { CreateCourierHandler } from '../../../../../src/delivery/core/application/commands/create-courier/CreateCourierHandler';
import { MoveCourierCommand } from '../../../../../src/delivery/core/application/commands/move-courier/MoveCourierCommand';
import { MoveCourierHandler } from '../../../../../src/delivery/core/application/commands/move-courier/MoveCourierHandler';
import { AssignOrderCommand } from '../../../../../src/delivery/core/application/commands/assign-order/AssignOrderCommand';
import { AssignOrderHandler } from '../../../../../src/delivery/core/application/commands/assign-order/AssignOrderHandler';
import { CompleteOrderCommand } from '../../../../../src/delivery/core/application/commands/complete-order/CompleteOrderCommand';
import { CompleteOrderHandler } from '../../../../../src/delivery/core/application/commands/complete-order/CompleteOrderHandler';
import { UnitOfWork } from '../../../../../src/delivery/core/ports/UnitOfWork';
import { OrderDistributionService } from '../../../../../src/delivery/core/domain/services/OrderDistributionService';

const noEvents = {
  dispatch: async () => undefined,
} as unknown as OrderEventsDispatcher;

describe('Courier persistence with PostgreSQL', () => {
  let dataSource: DataSource;
  let runner: QueryRunner;
  let repository: TypeOrmCourierRepository;

  beforeAll(async () => {
    dataSource = new DataSource(postgresOptions as DataSourceOptions);
    await dataSource.initialize();
    runner = dataSource.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    await runner.query(
      'CREATE TEMP TABLE orders (id uuid PRIMARY KEY, x integer NOT NULL, y integer NOT NULL, volume integer NOT NULL, status varchar(20) NOT NULL, created_at timestamptz NOT NULL DEFAULT statement_timestamp()) ON COMMIT DROP',
    );
    await runner.query(
      'CREATE TEMP TABLE couriers (id uuid PRIMARY KEY, x integer NOT NULL, y integer NOT NULL, name varchar NOT NULL, max_volume integer NOT NULL) ON COMMIT DROP',
    );
    await runner.query(
      'CREATE TEMP TABLE assignments (id uuid PRIMARY KEY, order_id uuid NOT NULL UNIQUE, x integer NOT NULL, y integer NOT NULL, volume integer NOT NULL, status varchar(20) NOT NULL, courier_id uuid NOT NULL REFERENCES couriers(id)) ON COMMIT DROP',
    );
    repository = new TypeOrmCourierRepository(
      runner.manager.getRepository(Courier),
    );
  });

  afterAll(async () => {
    if (runner?.isTransactionActive) await runner.rollbackTransaction();
    if (runner && !runner.isReleased) await runner.release();
    if (dataSource?.isInitialized) await dataSource.destroy();
  });

  it('completes an order and its assignment through one unit of work', async () => {
    const courier = new Courier(Location.create(2, 2), 'Complete courier');
    const order = new Order(
      Uuid.generate(),
      Location.create(2, 3),
      Volume.create(3),
    );
    courier.addAssignment(order);
    order.assign();
    await repository.add(courier);
    const orderRepository = new TypeOrmOrderRepository(
      runner.manager.getRepository(Order),
    );
    await orderRepository.add(order);
    const testSource = {
      transaction: (
        work: (manager: typeof runner.manager) => Promise<unknown>,
      ) => runner.manager.transaction(work),
    } as unknown as DataSource;
    const handler = new CompleteOrderHandler(
      new TypeOrmUnitOfWork(testSource),
      noEvents,
    );

    await handler.execute(
      new CompleteOrderCommand(courier.id.toString(), order.id.toString()),
    );

    expect((await orderRepository.findById(order.id))?.status).toBe(
      OrderStatus.Completed,
    );
    expect((await repository.findById(courier.id))?.assignments[0].status).toBe(
      AssignmentStatus.Completed,
    );
  });

  it('rolls back assignment completion if saving the order fails', async () => {
    const courier = new Courier(Location.create(2, 2), 'Rollback courier');
    const order = new Order(
      Uuid.generate(),
      Location.create(2, 3),
      Volume.create(3),
    );
    courier.addAssignment(order);
    order.assign();
    await repository.add(courier);
    const orderRepository = new TypeOrmOrderRepository(
      runner.manager.getRepository(Order),
    );
    await orderRepository.add(order);
    const testSource = {
      transaction: (
        work: (manager: typeof runner.manager) => Promise<unknown>,
      ) => runner.manager.transaction(work),
    } as unknown as DataSource;
    const realUnit = new TypeOrmUnitOfWork(testSource);
    const failingUnit: UnitOfWork = {
      transaction: (work) =>
        realUnit.transaction((repositories) =>
          work({
            ...repositories,
            orders: new Proxy(repositories.orders, {
              get(target, property) {
                if (property === 'update')
                  return async () => {
                    throw new Error('save failed');
                  };
                const value = Reflect.get(target, property, target);
                return typeof value === 'function' ? value.bind(target) : value;
              },
            }),
          }),
        ),
    };
    const handler = new CompleteOrderHandler(failingUnit, noEvents);

    await expect(
      handler.execute(
        new CompleteOrderCommand(courier.id.toString(), order.id.toString()),
      ),
    ).rejects.toThrow('save failed');
    expect((await orderRepository.findById(order.id))?.status).toBe(
      OrderStatus.Assigned,
    );
    expect((await repository.findById(courier.id))?.assignments[0].status).toBe(
      AssignmentStatus.Assigned,
    );
  });

  it('moves and persists a courier through the command handler', async () => {
    const courier = new Courier(Location.create(2, 2), 'Moving courier');
    await repository.add(courier);
    const testSource = {
      transaction: (
        work: (manager: typeof runner.manager) => Promise<unknown>,
      ) => runner.manager.transaction(work),
    } as unknown as DataSource;
    const handler = new MoveCourierHandler(new TypeOrmUnitOfWork(testSource));

    await handler.execute(
      new MoveCourierCommand(courier.id.toString(), Location.create(2, 3)),
    );
    const saved = await repository.findById(courier.id);
    expect(saved?.location.equals(Location.create(2, 3))).toBe(true);
    await handler.execute(
      new MoveCourierCommand(courier.id.toString(), Location.create(4, 3)),
    );
    expect(
      (await repository.findById(courier.id))?.location.equals(
        Location.create(3, 3),
      ),
    ).toBe(true);
  });

  it('creates and persists a courier through the command handler', async () => {
    const handler = new CreateCourierHandler(repository);
    await handler.execute(new CreateCourierCommand('Command courier'));

    const saved = (await repository.findAll()).find(
      (item) => item.name === 'Command courier',
    );
    expect(saved).toBeDefined();
    expect(saved?.location.equals(Location.create(1, 1))).toBe(true);
    expect(saved?.assignments).toEqual([]);
  });

  it('queries persisted couriers as read-only DTOs', async () => {
    const courier = new Courier(Location.create(4, 7), 'Query courier');
    await repository.add(courier);
    const handler = new GetAllCouriersHandler({
      query: (sql: string) => runner.query(sql),
    } as unknown as DataSource);

    const result = await handler.execute(new GetAllCouriersQuery());

    expect(result).toContainEqual({
      id: courier.id.toString(),
      name: 'Query courier',
      location: { x: 4, y: 7 },
    });
    expect((await repository.findById(courier.id))?.assignments).toEqual([]);
    expect(
      (await repository.findAll()).some((item) => item.id.equals(courier.id)),
    ).toBe(true);
  });

  it('restores a courier and its assignments, including after completion', async () => {
    const courier = new Courier(Location.create(2, 2), 'Alice');
    const first = new Order(
      Uuid.generate(),
      Location.create(2, 3),
      Volume.create(8),
    );
    const second = new Order(
      Uuid.generate(),
      Location.create(5, 5),
      Volume.create(10),
    );
    courier.addAssignment(first);
    courier.addAssignment(second);
    await repository.add(courier);
    const before = await runner.query(
      'SELECT id FROM assignments WHERE order_id = $1',
      [first.id.toString()],
    );

    const restored = await repository.findById(courier.id);
    expect(restored?.id.equals(courier.id)).toBe(true);
    expect(restored?.location.equals(Location.create(2, 2))).toBe(true);
    expect(restored?.assignments).toHaveLength(2);
    expect(
      restored?.canTakeOrder(
        new Order(Uuid.generate(), Location.create(1, 1), Volume.create(3)),
      ),
    ).toBe(false);
    restored!.completeAssignment(first.id);
    await repository.update(restored!);

    const again = await repository.findById(courier.id);
    expect(
      again?.assignments.find((a) => a.orderId.equals(first.id))?.status,
    ).toBe(AssignmentStatus.Completed);
    expect(
      again?.canTakeOrder(
        new Order(Uuid.generate(), Location.create(1, 1), Volume.create(10)),
      ),
    ).toBe(true);
    const after = await runner.query(
      'SELECT id FROM assignments WHERE order_id = $1',
      [first.id.toString()],
    );
    expect(after[0].id).toBe(before[0].id);
    expect(
      (await repository.findAll()).some((c) => c.id.equals(courier.id)),
    ).toBe(true);
  });

  it('rolls back changes to both aggregate repositories on failure', async () => {
    const courier = new Courier(Location.create(1, 1), 'Bob');
    const order = new Order(
      Uuid.generate(),
      Location.create(2, 1),
      Volume.create(3),
    );
    // Reuse this test connection so its temporary tables remain visible.
    const testSource = {
      transaction: (
        work: (manager: typeof runner.manager) => Promise<unknown>,
      ) => runner.manager.transaction(work),
    } as unknown as DataSource;
    const unit = new TypeOrmUnitOfWork(testSource);
    await expect(
      unit.transaction(async ({ orders, couriers }) => {
        await orders.add(order);
        await couriers.add(courier);
        courier.addAssignment(order);
        order.assign();
        await orders.update(order);
        await couriers.update(courier);
        throw new Error('rollback');
      }),
    ).rejects.toThrow('rollback');
    expect(
      await runner.manager.getRepository(Order).findOneBy({ id: order.id }),
    ).toBeNull();
    expect(await repository.findById(courier.id)).toBeNull();
  });

  it('assigns and saves an order and courier through the command handler', async () => {
    await runner.query('DELETE FROM pg_temp.assignments');
    await runner.query('DELETE FROM pg_temp.couriers');
    await runner.query('DELETE FROM pg_temp.orders');
    const courier = new Courier(Location.create(1, 1), 'Available');
    const order = new Order(
      Uuid.generate(),
      Location.create(2, 1),
      Volume.create(3),
    );
    await repository.add(courier);
    await new TypeOrmOrderRepository(runner.manager.getRepository(Order)).add(
      order,
    );
    const testSource = {
      transaction: (
        work: (manager: typeof runner.manager) => Promise<unknown>,
      ) => runner.manager.transaction(work),
    } as unknown as DataSource;
    const handler = new AssignOrderHandler(
      new TypeOrmUnitOfWork(testSource),
      new OrderDistributionService(),
      noEvents,
    );

    await handler.execute(new AssignOrderCommand());

    const savedOrder = await runner.manager
      .getRepository(Order)
      .findOneBy({ id: order.id });
    const savedCourier = await repository.findById(courier.id);
    expect(savedOrder?.status).toBe(OrderStatus.Assigned);
    expect(savedCourier?.assignments).toHaveLength(1);
    expect(savedCourier?.assignments[0].orderId.equals(order.id)).toBe(true);
  });
});
