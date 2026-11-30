import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CourierDto } from './CourierDto';
import { GetAllCouriersQuery } from './GetAllCouriersQuery';

type CourierRow = { id: string; name: string; x: number; y: number };

@Injectable()
export class GetAllCouriersHandler {
  constructor(private readonly dataSource: DataSource) {}

  async execute(_query: GetAllCouriersQuery): Promise<CourierDto[]> {
    const rows: CourierRow[] = await this.dataSource.query(
      'SELECT id, name, x, y FROM couriers',
    );

    return rows.map(({ id, name, x, y }) => ({
      id,
      name,
      location: { x, y },
    }));
  }
}
