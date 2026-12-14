import { OrderEventsDispatcher } from '../../../../../src/delivery/core/application/events/OrderEventsDispatcher';
import { randomUUID } from 'crypto';
import { DataSource, DataSourceOptions } from 'typeorm';
import { postgresOptions } from '../../../../../src/delivery/adapters/out/postgres/postgres.config';
import { TypeOrmCourierRepository } from '../../../../../src/delivery/adapters/out/postgres/TypeOrmCourierRepository';
import { TypeOrmOrderRepository } from '../../../../../src/delivery/adapters/out/postgres/TypeOrmOrderRepository';
import { Uuid } from '../../../../../src/common/Uuid';
import { Location } from '../../../../../src/delivery/core/domain/model/Location';
import { Volume } from '../../../../../src/delivery/core/domain/model/Volume';
import { Courier } from '../../../../../src/delivery/core/domain/model/courier/Courier';
import { Order } from '../../../../../src/delivery/core/domain/model/order/Order';
import { OrderStatus } from '../../../../../src/delivery/core/domain/model/order/OrderStatus';
import { AssignmentStatus } from '../../../../../src/delivery/core/domain/model/AssignmentStatus';
import { OrderDistributionService } from '../../../../../src/delivery/core/domain/services/OrderDistributionService';
import { UnitOfWork } from '../../../../../src/delivery/core/ports/UnitOfWork';
import { AssignOrderCommand } from '../../../../../src/delivery/core/application/commands/assign-order/AssignOrderCommand';
import { AssignOrderHandler } from '../../../../../src/delivery/core/application/commands/assign-order/AssignOrderHandler';
import { CompleteOrderCommand } from '../../../../../src/delivery/core/application/commands/complete-order/CompleteOrderCommand';
import { CompleteOrderHandler } from '../../../../../src/delivery/core/application/commands/complete-order/CompleteOrderHandler';
import { MoveCourierCommand } from '../../../../../src/delivery/core/application/commands/move-courier/MoveCourierCommand';
import { MoveCourierHandler } from '../../../../../src/delivery/core/application/commands/move-courier/MoveCourierHandler';

const noEvents = {
  dispatch: async () => undefined,
} as unknown as OrderEventsDispatcher;

describe('concurrent courier changes', () => {
  it.each(['move', 'assign', 'two assignments'] as const)(
    'serializes completion or assignment with %s',
    async (scenario) => {
      const schema = `test_${randomUUID().replace(/-/g, '')}`;
      const admin = new DataSource(postgresOptions as DataSourceOptions);
      await admin.initialize();
      let source: DataSource | undefined;
      try {
        await admin.query(`CREATE SCHEMA "${schema}"`);
        source = new DataSource({
          ...(postgresOptions as DataSourceOptions),
          schema,
          synchronize: true,
        } as DataSourceOptions);
        await source.initialize();
        await source.query(
          `ALTER TABLE "${schema}"."orders" ADD COLUMN created_at timestamptz NOT NULL DEFAULT statement_timestamp()`,
        );
        const db = source;
        const couriers = new TypeOrmCourierRepository(
          db.getRepository(Courier),
        );
        const orders = new TypeOrmOrderRepository(db.getRepository(Order));
        const courier = new Courier(Location.create(2, 2), 'Courier');
        const assigned = new Order(
          Uuid.generate(),
          Location.create(2, 2),
          Volume.create(2),
        );
        courier.addAssignment(assigned);
        assigned.assign();
        await orders.add(assigned);
        const pending = new Order(
          Uuid.generate(),
          Location.create(2, 2),
          Volume.create(2),
        );
        if (scenario !== 'move') await orders.add(pending);
        const secondPending = new Order(
          Uuid.generate(),
          Location.create(2, 2),
          Volume.create(2),
        );
        if (scenario === 'two assignments') await orders.add(secondPending);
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
            db.transaction(async (manager) => {
              const repo = new TypeOrmCourierRepository(
                manager.getRepository(Courier),
              );
              const one = repo.findByIdForUpdate.bind(repo);
              const all = repo.findAllForUpdate.bind(repo);
              const before = async () => {
                if (!first) {
                  const rows = await manager.query(
                    'SELECT pg_backend_pid() AS pid',
                  );
                  secondStarted(rows[0].pid as number);
                }
              };
              const after = async () => {
                if (first) {
                  firstLocked();
                  await release;
                }
              };
              repo.findByIdForUpdate = async (id) => {
                await before();
                const result = await one(id);
                await after();
                return result;
              };
              repo.findAllForUpdate = async () => {
                await before();
                const result = await all();
                await after();
                return result;
              };
              return work({
                couriers: repo,
                orders: new TypeOrmOrderRepository(
                  manager.getRepository(Order),
                ),
              });
            }),
        });
        const assign = (first: boolean) =>
          new AssignOrderHandler(
            unitOfWork(first),
            new OrderDistributionService(),
            noEvents,
          ).execute(new AssignOrderCommand());
        const first =
          scenario === 'two assignments'
            ? assign(true)
            : new CompleteOrderHandler(unitOfWork(true), noEvents).execute(
                new CompleteOrderCommand(
                  courier.id.toString(),
                  assigned.id.toString(),
                ),
              );
        let second: Promise<void> | undefined;
        try {
          await locked;
          second =
            scenario === 'move'
              ? new MoveCourierHandler(unitOfWork(false)).execute(
                  new MoveCourierCommand(
                    courier.id.toString(),
                    Location.create(3, 2),
                  ),
                )
              : assign(false);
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
        if (scenario !== 'two assignments') {
          expect(
            saved?.assignments.find((a) => a.orderId.equals(assigned.id))
              ?.status,
          ).toBe(AssignmentStatus.Completed);
          expect((await orders.findById(assigned.id))?.status).toBe(
            OrderStatus.Completed,
          );
        }
        if (scenario === 'move')
          expect(saved?.location.equals(Location.create(3, 2))).toBe(true);
        if (scenario !== 'move') {
          expect((await orders.findById(pending.id))?.status).toBe(
            OrderStatus.Assigned,
          );
          expect(
            saved?.assignments.some((a) => a.orderId.equals(pending.id)),
          ).toBe(true);
        }
        if (scenario === 'two assignments') {
          expect((await orders.findById(secondPending.id))?.status).toBe(
            OrderStatus.Assigned,
          );
          expect(
            saved?.assignments.some((a) => a.orderId.equals(secondPending.id)),
          ).toBe(true);
        }
      } finally {
        if (source?.isInitialized) await source.destroy();
        await admin.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
        await admin.destroy();
      }
    },
    15000,
  );
});
