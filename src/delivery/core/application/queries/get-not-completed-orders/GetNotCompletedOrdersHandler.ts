import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { OrderStatus } from '../../../domain/model/order/OrderStatus';
import { OrderDto } from './OrderDto';
import { GetNotCompletedOrdersQuery } from './GetNotCompletedOrdersQuery';

type OrderRow = { id: string; x: number; y: number };

@Injectable()
export class GetNotCompletedOrdersHandler {
  constructor(private readonly dataSource: DataSource) {}

  async execute(_query: GetNotCompletedOrdersQuery): Promise<OrderDto[]> {
    const rows: OrderRow[] = await this.dataSource.query(
      'SELECT id, x, y FROM orders WHERE status IN ($1, $2)',
      [OrderStatus.Created, OrderStatus.Assigned],
    );
    return rows.map(({ id, x, y }) => ({ id, location: { x, y } }));
  }
}
