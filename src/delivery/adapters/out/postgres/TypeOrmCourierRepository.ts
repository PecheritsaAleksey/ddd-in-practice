import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Uuid } from '../../../../common/Uuid';
import { Courier } from '../../../core/domain/model/courier/Courier';
import { CourierRepository } from '../../../core/ports/CourierRepository';

@Injectable()
export class TypeOrmCourierRepository implements CourierRepository {
  constructor(
    @InjectRepository(Courier) private readonly records: Repository<Courier>,
  ) {}

  async add(courier: Courier): Promise<void> {
    await this.records.manager.transaction(async (manager) => {
      const repository = manager.getRepository(Courier);
      if (await repository.existsBy({ id: courier.id }))
        throw new Error('Courier already exists');
      await repository.save(courier);
    });
  }

  async update(courier: Courier): Promise<void> {
    await this.records.manager.transaction(async (manager) => {
      const repository = manager.getRepository(Courier);
      if (!(await repository.existsBy({ id: courier.id })))
        throw new Error('Courier not found');
      await repository.save(courier);
    });
  }

  async findById(id: Uuid): Promise<Courier | null> {
    const courier = await this.records.findOneBy({ id });
    courier?.validateLoadedState();
    return courier;
  }

  async findByIdForUpdate(id: Uuid): Promise<Courier | null> {
    if (!this.records.manager.queryRunner?.isTransactionActive) {
      throw new Error('Courier lock requires an active transaction');
    }

    const locked = await this.records
      .createQueryBuilder('courier')
      .select('courier.id')
      .where('courier.id = :id', { id: id.toString() })
      .setLock('pessimistic_write')
      .getRawOne();

    return locked ? this.findById(id) : null;
  }

  async findAll(): Promise<Courier[]> {
    const couriers = await this.records.find();
    couriers.forEach((courier) => courier.validateLoadedState());
    return couriers;
  }

  async findAllForUpdate(): Promise<Courier[]> {
    if (!this.records.manager.queryRunner?.isTransactionActive) {
      throw new Error('Courier lock requires an active transaction');
    }
    const rows: { id: string }[] = await this.records
      .createQueryBuilder('courier')
      .select('courier.id', 'id')
      .orderBy('courier.id', 'ASC')
      .setLock('pessimistic_write')
      .getRawMany();
    if (rows.length === 0) return [];
    const couriers = await this.records.findBy({
      id: In(rows.map((row) => Uuid.create(row.id))),
    });
    couriers.forEach((courier) => courier.validateLoadedState());
    return couriers;
  }
}
