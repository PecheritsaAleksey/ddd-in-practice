import { Logger } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { Test } from '@nestjs/testing';
import { AssignOrderJob } from '../../../../../src/delivery/adapters/in/jobs/AssignOrderJob';
import { AssignOrderCommand } from '../../../../../src/delivery/core/application/commands/assign-order/AssignOrderCommand';
import { AssignOrderHandler } from '../../../../../src/delivery/core/application/commands/assign-order/AssignOrderHandler';
import { NoCreatedOrderError } from '../../../../../src/delivery/core/application/errors/NoCreatedOrderError';
import { NoAvailableCourierError } from '../../../../../src/delivery/core/domain/errors/NoAvailableCourierError';

describe('AssignOrderJob', () => {
  const execute = jest.fn();
  let job: AssignOrderJob;

  beforeEach(() => {
    execute.mockReset().mockResolvedValue(undefined);
    job = new AssignOrderJob({ execute } as unknown as AssignOrderHandler);
  });

  it('passes an assignment command to the handler', async () => {
    await job.run();
    expect(execute).toHaveBeenCalledWith(new AssignOrderCommand());
  });

  it('skips overlapping runs and allows a new run after completion', async () => {
    let finish!: () => void;
    execute.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
    );
    const first = job.run();
    await job.run();
    expect(execute).toHaveBeenCalledTimes(1);
    finish();
    await first;
    await job.run();
    expect(execute).toHaveBeenCalledTimes(2);
  });

  it.each([
    [new NoCreatedOrderError(), false],
    [new NoAvailableCourierError(), false],
    [new Error('database unavailable'), true],
  ])('allows future runs after a failure', async (error, shouldLog) => {
    const log = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    try {
      execute.mockRejectedValueOnce(error);
      await expect(job.run()).resolves.toBeUndefined();
      await job.run();
      expect(execute).toHaveBeenCalledTimes(2);
      if (shouldLog) {
        expect(log).toHaveBeenCalled();
      } else {
        expect(log).not.toHaveBeenCalled();
      }
    } finally {
      log.mockRestore();
    }
  });

  it('registers a one-second interval with Nest scheduling', async () => {
    jest.useFakeTimers();
    const moduleRef = await Test.createTestingModule({
      imports: [ScheduleModule.forRoot()],
      providers: [
        AssignOrderJob,
        { provide: AssignOrderHandler, useValue: { execute } },
      ],
    }).compile();
    try {
      await moduleRef.init();
      await jest.advanceTimersByTimeAsync(999);
      expect(execute).not.toHaveBeenCalled();
      await jest.advanceTimersByTimeAsync(2001);
      expect(execute).toHaveBeenCalledTimes(3);
    } finally {
      await moduleRef.close();
      jest.useRealTimers();
    }
  });
});
