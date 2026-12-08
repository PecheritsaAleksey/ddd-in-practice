import { CreateCourierCommand } from '../../../../../../src/delivery/core/application/commands/create-courier/CreateCourierCommand';
import { CreateCourierHandler } from '../../../../../../src/delivery/core/application/commands/create-courier/CreateCourierHandler';
import { Location } from '../../../../../../src/delivery/core/domain/model/Location';
import { Courier } from '../../../../../../src/delivery/core/domain/model/courier/Courier';
import { CourierRepository } from '../../../../../../src/delivery/core/ports/CourierRepository';

describe('CreateCourierHandler', () => {
  let add: jest.Mock;
  let handler: CreateCourierHandler;

  beforeEach(() => {
    add = jest.fn().mockResolvedValue(undefined);
    handler = new CreateCourierHandler({ add } as unknown as CourierRepository);
  });

  it('creates and saves a courier at the initial location', async () => {
    const id = await handler.execute(new CreateCourierCommand('Anna'));

    expect(add).toHaveBeenCalledTimes(1);
    const courier = add.mock.calls[0][0] as Courier;
    expect(courier).toBeInstanceOf(Courier);
    expect(id).toBe(courier.id.toString());
    expect(courier.name).toBe('Anna');
    expect(courier.id.toString()).toMatch(/^[0-9a-f-]{36}$/);
    expect(courier.location.equals(Location.create(1, 1))).toBe(true);
    expect(courier.maxVolume.value).toBe(20);
    expect(courier.assignments).toEqual([]);
  });

  it.each(['', '   '])(
    'does not save a courier with invalid name %p',
    async (name) => {
      await expect(
        handler.execute(new CreateCourierCommand(name)),
      ).rejects.toThrow();
      expect(add).not.toHaveBeenCalled();
    },
  );

  it('propagates errors from the repository', async () => {
    const error = new Error('database unavailable');
    add.mockRejectedValue(error);
    await expect(
      handler.execute(new CreateCourierCommand('Anna')),
    ).rejects.toBe(error);
  });
});
