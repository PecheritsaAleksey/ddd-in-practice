import { MoveCourierCommand } from '../../../../../../src/delivery/core/application/commands/move-courier/MoveCourierCommand';
import { MoveCourierHandler } from '../../../../../../src/delivery/core/application/commands/move-courier/MoveCourierHandler';
import { CourierNotFoundError } from '../../../../../../src/delivery/core/application/errors/CourierNotFoundError';
import { Location } from '../../../../../../src/delivery/core/domain/model/Location';
import { Courier } from '../../../../../../src/delivery/core/domain/model/courier/Courier';
import { CourierRepository } from '../../../../../../src/delivery/core/ports/CourierRepository';
import { UnitOfWork } from '../../../../../../src/delivery/core/ports/UnitOfWork';

describe('MoveCourierHandler', () => {
  let courier: Courier;
  let findById: jest.Mock;
  let update: jest.Mock;
  let handler: MoveCourierHandler;

  beforeEach(() => {
    courier = new Courier(Location.create(2, 2), 'Anna');
    findById = jest.fn().mockResolvedValue(courier);
    update = jest.fn().mockResolvedValue(undefined);
    const couriers = {
      findByIdForUpdate: findById,
      update,
    } as unknown as CourierRepository;
    handler = new MoveCourierHandler({
      transaction: async (work) => work({ couriers, orders: {} as never }),
    } as UnitOfWork);
  });

  it('loads, moves and saves the courier', async () => {
    const location = Location.create(2, 3);
    await handler.execute(
      new MoveCourierCommand(courier.id.toString(), location),
    );

    expect(findById).toHaveBeenCalledTimes(1);
    expect(findById.mock.calls[0][0].equals(courier.id)).toBe(true);
    expect(courier.location.equals(location)).toBe(true);
    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith(courier);
  });

  it('does not save when the courier is missing', async () => {
    findById.mockResolvedValue(null);
    await expect(
      handler.execute(
        new MoveCourierCommand(courier.id.toString(), Location.create(2, 3)),
      ),
    ).rejects.toThrow(CourierNotFoundError);
    expect(update).not.toHaveBeenCalled();
  });

  it('does not query or save for an invalid id', async () => {
    await expect(
      handler.execute(new MoveCourierCommand('invalid', Location.create(2, 3))),
    ).rejects.toThrow();
    expect(findById).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it('saves an intermediate step towards a distant destination', async () => {
    await handler.execute(
      new MoveCourierCommand(courier.id.toString(), Location.create(3, 3)),
    );
    expect(courier.location.equals(Location.create(3, 2))).toBe(true);
    expect(update).toHaveBeenCalledWith(courier);
  });

  it('propagates a repository failure', async () => {
    const error = new Error('database unavailable');
    update.mockRejectedValue(error);
    await expect(
      handler.execute(
        new MoveCourierCommand(courier.id.toString(), Location.create(2, 3)),
      ),
    ).rejects.toBe(error);
  });
});
