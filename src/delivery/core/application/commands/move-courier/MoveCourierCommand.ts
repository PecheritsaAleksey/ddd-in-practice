import { Location } from '../../../domain/model/Location';

export class MoveCourierCommand {
  constructor(
    public readonly courierId: string,
    public readonly location: Location,
  ) {}
}
