import { Inject, Injectable } from '@nestjs/common';
import { Uuid } from '../../../../../common/Uuid';
import {
  COURIER_REPOSITORY,
  CourierRepository,
} from '../../../ports/CourierRepository';
import { CourierNotFoundError } from '../../errors/CourierNotFoundError';
import { MoveCourierCommand } from './MoveCourierCommand';

@Injectable()
export class MoveCourierHandler {
  constructor(
    @Inject(COURIER_REPOSITORY) private readonly couriers: CourierRepository,
  ) {}

  async execute(command: MoveCourierCommand): Promise<void> {
    const id = Uuid.create(command.courierId);
    const courier = await this.couriers.findById(id);
    if (!courier) throw new CourierNotFoundError(id.toString());

    courier.updateLocation(command.location);
    await this.couriers.update(courier);
  }
}
