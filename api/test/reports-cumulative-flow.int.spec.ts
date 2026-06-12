import { INestApplication } from '@nestjs/common';
import { createTestApp } from './helpers/test-app';
import { UsersService } from '@/apps/users/users.service';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { ReportsService } from '@/apps/reports/reports.service';

let app: INestApplication;
let users: UsersService;
let workspaces: WorkspacesService;
let reports: ReportsService;

beforeAll(async () => {
  app = await createTestApp();
  users = app.get(UsersService);
  workspaces = app.get(WorkspacesService);
  reports = app.get(ReportsService);
});

afterAll(async () => {
  await app.close();
});

describe('Reports — cumulative-flow', () => {
  it('returns one zeroed row per bucket for a workspace with no tasks', async () => {
    const user = await users.create({ email: 'cf-empty@test.local', firstName: 'CF', lastName: 'Empty' });
    const ws = await workspaces.create({ name: 'CF Empty WS', ownerUuid: user.uuid });

    const res = await reports.run(ws.uuid, 'cumulative-flow', {
      dateRange: { from: '2026-01-01', to: '2026-01-07' },
      granularity: 'day',
    });

    expect(res.summary?.buckets).toBe(7);
    expect(res.series).toHaveLength(2);
    for (const series of res.series!) {
      expect(series.points).toHaveLength(7);
      for (const point of series.points) {
        expect(point.y).toBe(0);
      }
    }
    expect(new Set(res.series![0].points.map((p) => p.x)).size).toBe(7);
  });
});
