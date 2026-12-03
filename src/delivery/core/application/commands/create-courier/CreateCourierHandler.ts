import { Inject, Injectable } from '@nestjs/common';
import { Location } from '../../../domain/model/Location';
import { Courier } from '../../../domain/model/courier/Courier';
import {
  COURIER_REPOSITORY,
  CourierRepository,
} from '../../../ports/CourierRepository';
import { CreateCourierCommand } from './CreateCourierCommand';

@Injectable()
export class CreateCourierHandler {
  constructor(
    @Inject(COURIER_REPOSITORY) private readonly couriers: CourierRepository,
  ) {}

  async execute(command: CreateCourierCommand): Promise<string> {
    const courier = new Courier(Location.create(1, 1), command.name);
    await this.couriers.add(courier);
    return courier.id.toString();
  }
}
