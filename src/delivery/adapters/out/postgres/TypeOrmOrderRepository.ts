import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import { Uuid } from '../../../../common/Uuid';
import { Order } from '../../../core/domain/model/order/Order';
import { OrderStatus } from '../../../core/domain/model/order/OrderStatus';
import { OrderRepository } from '../../../core/ports/OrderRepository';
import { OrderAlreadyExistsError } from '../../../core/application/errors/OrderAlreadyExistsError';

@Injectable()
export class TypeOrmOrderRepository implements OrderRepository {
  constructor(
    @InjectRepository(Order)
    private readonly records: Repository<Order>,
  ) {}

  async add(order: Order): Promise<void> {
    try {
      await this.records.insert(order as QueryDeepPartialEntity<Order>);
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        error.driverError?.code === '23505' &&
        error.driverError?.constraint === 'PK_710e2d4957aa5878dfe94e4ac2f'
      ) {
        throw new OrderAlreadyExistsError();
      }
      throw error;
    }
  }

  async update(order: Order): Promise<void> {
    const result = await this.records.update(
      order.id.toString(),
      order as QueryDeepPartialEntity<Order>,
    );
    if (result.affected === 0) throw new Error('Order not found');
  }

  async findById(id: Uuid): Promise<Order | null> {
    return this.records.findOneBy({ id });
  }

  async findOneCreated(): Promise<Order | null> {
    return this.records
      .createQueryBuilder('orders')
      .where('orders.status = :status', { status: OrderStatus.Created })
      .orderBy('orders.created_at', 'ASC')
      .addOrderBy('orders.id', 'ASC')
      .getOne();
  }

  async findOneCreatedForUpdate(): Promise<Order | null> {
    if (!this.records.manager.queryRunner?.isTransactionActive) {
      throw new Error('Order lock requires an active transaction');
    }
    return this.records
      .createQueryBuilder('orders')
      .where('orders.status = :status', { status: OrderStatus.Created })
      .orderBy('orders.created_at', 'ASC')
      .addOrderBy('orders.id', 'ASC')
      .setLock('pessimistic_write')
      .getOne();
  }

  async findAllAssigned(): Promise<Order[]> {
    return this.records
      .createQueryBuilder('orders')
      .where('orders.status = :status', { status: OrderStatus.Assigned })
      .getMany();
  }
}
