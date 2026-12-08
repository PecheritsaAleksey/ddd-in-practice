import { Inject, Injectable } from '@nestjs/common';
import { Uuid } from '../../../../../common/Uuid';
import { UNIT_OF_WORK, UnitOfWork } from '../../../ports/UnitOfWork';
import { CourierNotFoundError } from '../../errors/CourierNotFoundError';
import { MoveCourierCommand } from './MoveCourierCommand';

@Injectable()
export class MoveCourierHandler {
  constructor(@Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork) {}

  async execute(command: MoveCourierCommand): Promise<void> {
    const id = Uuid.create(command.courierId);
    await this.unitOfWork.transaction(async ({ couriers }) => {
      const courier = await couriers.findByIdForUpdate(id);
      if (!courier) throw new CourierNotFoundError(id.toString());
      courier.moveTowards(command.location);
      await couriers.update(courier);
    });
  }
}
