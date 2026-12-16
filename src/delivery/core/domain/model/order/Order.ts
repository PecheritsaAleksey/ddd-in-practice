import { Aggregate } from '../../../../../common/Aggregate';
import { Uuid } from '../../../../../common/Uuid';
import { Location } from '../Location';
import { Volume } from '../Volume';
import { OrderStatus } from './OrderStatus';
import { AfterLoad, Column, Entity, PrimaryColumn } from 'typeorm';
import { OrderCompletionError } from '../../errors/OrderCompletionError';
import { OrderAssigned } from '../../events/OrderAssigned';
import { OrderCompleted } from '../../events/OrderCompleted';

@Entity({ name: 'orders' })
export class Order extends Aggregate<Uuid> {
  @PrimaryColumn('uuid', {
    transformer: {
      to: (id: Uuid) => id.toString(),
      from: (id: string) => Uuid.create(id),
    },
  })
  public override readonly id: Uuid;

  @Column({ name: 'status', type: 'varchar', length: 20 })
  private _status: OrderStatus;
  @Column({ name: 'x', type: 'integer' })
  private _x: number;
  @Column({ name: 'y', type: 'integer' })
  private _y: number;
  @Column({
    name: 'volume',
    type: 'integer',
    transformer: {
      to: (volume: Volume) => volume.value,
      from: (value: number) => Volume.create(value),
    },
  })
  private _volume: Volume;

  constructor(id: Uuid, location: Location, volume: Volume) {
    if (id === null || id === undefined || !(id instanceof Uuid)) {
      throw new Error('id is required');
    }

    if (
      location === null ||
      location === undefined ||
      !(location instanceof Location)
    ) {
      throw new Error('location is required');
    }

    if (
      volume === null ||
      volume === undefined ||
      !(volume instanceof Volume)
    ) {
      throw new Error('volume is required');
    }

    super(id);
    this.id = id;
    this._x = location.xCoordinate;
    this._y = location.yCoordinate;
    this._volume = volume;
    this._status = OrderStatus.Created;
  }

  @AfterLoad()
  private validateLoadedState(): void {
    Location.create(this._x, this._y);
    if (!Object.values(OrderStatus).includes(this._status)) {
      throw new Error('Invalid status');
    }
  }

  public assign(): void {
    if (this._status === OrderStatus.Assigned) return;
    if (this._status !== OrderStatus.Created) {
      throw new Error('Cannot assign an order that is not Created');
    }
    this._status = OrderStatus.Assigned;
    this.recordDomainEvent(new OrderAssigned(this.id));
  }

  public complete(): void {
    if (this._status === OrderStatus.Completed) return;
    if (this._status !== OrderStatus.Assigned) {
      throw new OrderCompletionError(
        'Cannot change status from Created to Completed',
      );
    }
    this._status = OrderStatus.Completed;
    this.recordDomainEvent(new OrderCompleted(this.id));
  }

  public get status(): OrderStatus {
    return this._status;
  }

  public get location(): Location {
    return Location.create(this._x, this._y);
  }

  public get volume(): Volume {
    return this._volume;
  }
}
