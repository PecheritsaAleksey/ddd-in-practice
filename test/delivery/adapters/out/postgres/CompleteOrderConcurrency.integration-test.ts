import { OrderEventsDispatcher } from '../../../../../src/delivery/core/application/events/OrderEventsDispatcher';
import { randomUUID } from 'crypto';
import { DataSource, DataSourceOptions } from 'typeorm';
import { postgresOptions } from '../../../../../src/delivery/adapters/out/postgres/postgres.config';
import { TypeOrmCourierRepository } from '../../../../../src/delivery/adapters/out/postgres/TypeOrmCourierRepository';
import { TypeOrmOrderRepository } from '../../../../../src/delivery/adapters/out/postgres/TypeOrmOrderRepository';
import { CompleteOrderCommand } from '../../../../../src/delivery/core/application/commands/complete-order/CompleteOrderCommand';
import { CompleteOrderHandler } from '../../../../../src/delivery/core/application/commands/complete-order/CompleteOrderHandler';
import { Uuid } from '../../../../../src/common/Uuid';
import { AssignmentStatus } from '../../../../../src/delivery/core/domain/model/AssignmentStatus';
import { Location } from '../../../../../src/delivery/core/domain/model/Location';
import { Volume } from '../../../../../src/delivery/core/domain/model/Volume';
import { Courier } from '../../../../../src/delivery/core/domain/model/courier/Courier';
import { Order } from '../../../../../src/delivery/core/domain/model/order/Order';
import { OrderStatus } from '../../../../../src/delivery/core/domain/model/order/OrderStatus';
import { UnitOfWork } from '../../../../../src/delivery/core/ports/UnitOfWork';

const noEvents = {
  dispatch: async () => undefined,
} as unknown as OrderEventsDispatcher;

describe('concurrent order completion', () => {
  it('waits for the courier lock and preserves both completed assignments', async () => {
    const schema = `test_${randomUUID().replace(/-/g, '')}`;
    const admin = new DataSource(postgresOptions as DataSourceOptions);
    await admin.initialize();
    let dataSource: DataSource | undefined;
    try {
      await admin.query(`CREATE SCHEMA "${schema}"`);
      dataSource = new DataSource({
        ...(postgresOptions as DataSourceOptions),
        schema,
        synchronize: true,
      } as DataSourceOptions);
      await dataSource.initialize();
      const source = dataSource;
      const couriers = new TypeOrmCourierRepository(
        source.getRepository(Courier),
      );
      const orders = new TypeOrmOrderRepository(source.getRepository(Order));
      const courier = new Courier(Location.create(2, 2), 'Concurrent courier');
      const firstOrder = new Order(
        Uuid.generate(),
        Location.create(2, 2),
        Volume.create(2),
      );
      const secondOrder = new Order(
        Uuid.generate(),
        Location.create(2, 2),
        Volume.create(2),
      );
      courier.addAssignment(firstOrder);
      courier.addAssignment(secondOrder);
      firstOrder.assign();
      secondOrder.assign();
      await orders.add(firstOrder);
      await orders.add(secondOrder);
      await couriers.add(courier);

      let releaseFirst!: () => void;
      let firstLocked!: () => void;
      let secondStarted!: (pid: number) => void;
      const release = new Promise<void>((resolve) => {
        releaseFirst = resolve;
      });
      const locked = new Promise<void>((resolve) => {
        firstLocked = resolve;
      });
      const secondPid = new Promise<number>((resolve) => {
        secondStarted = resolve;
      });
      const unitOfWork = (first: boolean): UnitOfWork => ({
        transaction: (work) =>
          source.transaction(async (manager) => {
            const repo = new TypeOrmCourierRepository(
              manager.getRepository(Courier),
            );
            const original = repo.findByIdForUpdate.bind(repo);
            repo.findByIdForUpdate = async (id) => {
              if (!first) {
                const rows = await manager.query(
                  'SELECT pg_backend_pid() AS pid',
                );
                secondStarted(rows[0].pid as number);
              }
              const result = await original(id);
              if (first) {
                firstLocked();
                await release;
              }
              return result;
            };
            return work({
              couriers: repo,
              orders: new TypeOrmOrderRepository(manager.getRepository(Order)),
            });
          }),
      });
      const firstHandler = new CompleteOrderHandler(unitOfWork(true), noEvents);
      const secondHandler = new CompleteOrderHandler(
        unitOfWork(false),
        noEvents,
      );
      const first = firstHandler.execute(
        new CompleteOrderCommand(
          courier.id.toString(),
          firstOrder.id.toString(),
        ),
      );
      let second: Promise<void> | undefined;
      try {
        await locked;
        second = secondHandler.execute(
          new CompleteOrderCommand(
            courier.id.toString(),
            secondOrder.id.toString(),
          ),
        );
        const pid = await secondPid;
        let blocked = false;
        for (let attempt = 0; attempt < 100; attempt++) {
          const rows = await admin.query(
            'SELECT cardinality(pg_blocking_pids($1)) > 0 AS blocked',
            [pid],
          );
          if (rows[0].blocked) {
            blocked = true;
            break;
          }
          await new Promise((resolve) => setTimeout(resolve, 20));
        }
        expect(blocked).toBe(true);
      } finally {
        releaseFirst();
        await Promise.all([first, ...(second ? [second] : [])]);
      }

      const saved = await couriers.findById(courier.id);
      expect(saved?.assignments.map((a) => a.status)).toEqual([
        AssignmentStatus.Completed,
        AssignmentStatus.Completed,
      ]);
      expect((await orders.findById(firstOrder.id))?.status).toBe(
        OrderStatus.Completed,
      );
      expect((await orders.findById(secondOrder.id))?.status).toBe(
        OrderStatus.Completed,
      );
    } finally {
      if (dataSource?.isInitialized) await dataSource.destroy();
      await admin.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await admin.destroy();
    }
  }, 15000);
});
