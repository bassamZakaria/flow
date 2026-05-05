import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateTaskDto, CreateTaskLifecycleStepDto } from './task.dto';

describe('CreateTaskDto estimatedMinutes bounds', () => {
  it('rejects per-step estimatedMinutes above one year (525960)', async () => {
    const dto = plainToInstance(CreateTaskLifecycleStepDto, {
      stepUuid: '11111111-1111-4111-8111-111111111111',
      estimatedMinutes: 525961,
    });
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
    expect(JSON.stringify(errors)).toMatch(/max/i);
  });

  it('accepts per-step estimatedMinutes at the bound (525960)', async () => {
    const dto = plainToInstance(CreateTaskLifecycleStepDto, {
      stepUuid: '11111111-1111-4111-8111-111111111111',
      estimatedMinutes: 525960,
    });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('rejects task-level estimatedMinutes above one year', async () => {
    const dto = plainToInstance(CreateTaskDto, {
      projectUuid: '22222222-2222-4222-8222-222222222222',
      title: 't',
      estimatedMinutes: 525961,
    });
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
  });
});
