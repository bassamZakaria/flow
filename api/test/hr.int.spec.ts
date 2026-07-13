import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { createTestApp } from './helpers/test-app';
import { UsersService } from '@/apps/users/users.service';
import { HrService } from '@/apps/hr/hr.service';
import {
  VacationStatus,
  VacationType,
} from '@/data-service/entities/hr/vacation-request.entity';

let app: INestApplication;
let users: UsersService;
let hr: HrService;
let ds: DataSource;
let counter = 0;

function uniqueEmail(p: string) {
  return `${p}-${++counter}@test.local`;
}

async function seedUser(prefix: string) {
  return users.create({
    email: uniqueEmail(prefix),
    firstName: prefix,
    lastName: 'Test',
  });
}

// Deciders in these unit-level tests call hr.approve/reject directly with no
// workspace context, so they're minted as global system admins to satisfy
// the decider-scoping check (see HrService.assertCanDecide).
async function seedDecider(prefix: string) {
  const decider = await seedUser(prefix);
  await ds.query('UPDATE "user" SET is_system_admin = true WHERE id = $1', [decider.id]);
  return decider;
}

function addDays(base: string, days: number): string {
  const d = new Date(`${base}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

beforeAll(async () => {
  app = await createTestApp();
  users = app.get(UsersService);
  hr = app.get(HrService);
  ds = app.get(DataSource);
});

afterAll(async () => {
  await app.close();
});

describe('HR / VacationRequests', () => {
  describe('create', () => {
    it('creates a PENDING vacation request', async () => {
      const user = await seedUser('req');
      const rec = await hr.create({
        requesterUuid: user.uuid,
        type: VacationType.Vacation,
        startDate: new Date('2026-05-01'),
        endDate: new Date('2026-05-05'),
        reason: 'Holiday',
      });

      expect(rec.status).toBe(VacationStatus.Pending);
      expect(rec.requesterId).toBe(user.id);
      expect(rec.type).toBe(VacationType.Vacation);
      expect(rec.reason).toBe('Holiday');
    });

    it('rejects when endDate is before startDate', async () => {
      const user = await seedUser('baddates');
      await expect(
        hr.create({
          requesterUuid: user.uuid,
          type: VacationType.Sick,
          startDate: new Date('2026-05-05'),
          endDate: new Date('2026-05-01'),
        }),
      ).rejects.toThrow(/endDate must be on or after startDate/);
    });

    it('rejects when requester uuid does not exist', async () => {
      await expect(
        hr.create({
          requesterUuid: '00000000-0000-0000-0000-000000000000',
          type: VacationType.Personal,
          startDate: new Date('2026-05-01'),
          endDate: new Date('2026-05-02'),
        }),
      ).rejects.toThrow();
    });

    it('rejects overlapping pending requests for the same user', async () => {
      const user = await seedUser('overlap');
      await hr.create({
        requesterUuid: user.uuid,
        type: VacationType.Vacation,
        startDate: new Date('2026-06-01'),
        endDate: new Date('2026-06-10'),
      });
      await expect(
        hr.create({
          requesterUuid: user.uuid,
          type: VacationType.Vacation,
          startDate: new Date('2026-06-05'),
          endDate: new Date('2026-06-08'),
        }),
      ).rejects.toThrow(/covering these dates/);
    });
  });

  describe('update', () => {
    it('updates a pending request', async () => {
      const user = await seedUser('upd');
      const rec = await hr.create({
        requesterUuid: user.uuid,
        type: VacationType.Vacation,
        startDate: new Date('2026-07-01'),
        endDate: new Date('2026-07-02'),
      });
      const updated = await hr.update(rec.uuid, {
        reason: 'updated reason',
        type: VacationType.Personal,
      });
      expect(updated.reason).toBe('updated reason');
      expect(updated.type).toBe(VacationType.Personal);
    });

    it('refuses to update a non-pending request', async () => {
      const user = await seedUser('updapproved');
      const decider = await seedDecider('decider1');
      const rec = await hr.create({
        requesterUuid: user.uuid,
        type: VacationType.Vacation,
        startDate: new Date('2026-07-10'),
        endDate: new Date('2026-07-12'),
      });
      await hr.approve(rec.uuid, { deciderUuid: decider.uuid });

      await expect(
        hr.update(rec.uuid, { reason: 'x' }),
      ).rejects.toThrow(/pending/);
    });
  });

  describe('approve / reject / cancel', () => {
    it('approves a pending request', async () => {
      const user = await seedUser('appR');
      const decider = await seedDecider('dec');
      const rec = await hr.create({
        requesterUuid: user.uuid,
        type: VacationType.Vacation,
        startDate: new Date('2026-08-01'),
        endDate: new Date('2026-08-03'),
      });
      const approved = await hr.approve(rec.uuid, {
        deciderUuid: decider.uuid,
        note: 'OK',
      });
      expect(approved.status).toBe(VacationStatus.Approved);
      expect(approved.decisionNote).toBe('OK');
      expect(approved.decidedAt).toBeTruthy();
    });

    it('refuses to approve an already approved request', async () => {
      const user = await seedUser('reapp');
      const decider = await seedDecider('dec2');
      const rec = await hr.create({
        requesterUuid: user.uuid,
        type: VacationType.Vacation,
        startDate: new Date('2026-08-10'),
        endDate: new Date('2026-08-11'),
      });
      await hr.approve(rec.uuid, { deciderUuid: decider.uuid });
      await expect(
        hr.approve(rec.uuid, { deciderUuid: decider.uuid }),
      ).rejects.toThrow(/pending/);
    });

    it('rejects a pending request', async () => {
      const user = await seedUser('rej');
      const decider = await seedDecider('dec3');
      const rec = await hr.create({
        requesterUuid: user.uuid,
        type: VacationType.Sick,
        startDate: new Date('2026-08-20'),
        endDate: new Date('2026-08-21'),
      });
      const rejected = await hr.reject(rec.uuid, {
        deciderUuid: decider.uuid,
        note: 'Bad dates',
      });
      expect(rejected.status).toBe(VacationStatus.Rejected);
      expect(rejected.decisionNote).toBe('Bad dates');
    });

    it('cancels a pending request', async () => {
      const user = await seedUser('cxl');
      const rec = await hr.create({
        requesterUuid: user.uuid,
        type: VacationType.Vacation,
        startDate: new Date('2026-09-01'),
        endDate: new Date('2026-09-02'),
      });
      const cancelled = await hr.cancel(rec.uuid);
      expect(cancelled.status).toBe(VacationStatus.Cancelled);
    });

    it('refuses to cancel an already-rejected request', async () => {
      const user = await seedUser('cxlrej');
      const decider = await seedDecider('dec4');
      const rec = await hr.create({
        requesterUuid: user.uuid,
        type: VacationType.Vacation,
        startDate: new Date('2026-09-10'),
        endDate: new Date('2026-09-11'),
      });
      await hr.reject(rec.uuid, { deciderUuid: decider.uuid });
      await expect(hr.cancel(rec.uuid)).rejects.toThrow(/rejected/i);
    });
  });

  describe('list / calendar / outToday / upcoming', () => {
    it('lists requests filtered by status', async () => {
      const user = await seedUser('lst');
      await hr.create({
        requesterUuid: user.uuid,
        type: VacationType.Vacation,
        startDate: new Date('2026-10-01'),
        endDate: new Date('2026-10-02'),
      });
      const result = await hr.list({
        status: VacationStatus.Pending,
        requesterUuid: user.uuid,
        page: 1,
        pageSize: 20,
        skip: 0,
        take: 20,
      } as Parameters<HrService['list']>[0]);
      expect(result.items.length).toBeGreaterThan(0);
      expect(result.items.every((i) => i.status === VacationStatus.Pending)).toBe(true);
    });

    it('calendar returns only approved overlapping entries', async () => {
      const user = await seedUser('cal');
      const decider = await seedDecider('caldec');
      const rec = await hr.create({
        requesterUuid: user.uuid,
        type: VacationType.Vacation,
        startDate: new Date('2026-11-10'),
        endDate: new Date('2026-11-15'),
      });
      await hr.approve(rec.uuid, { deciderUuid: decider.uuid });

      const entries = await hr.calendar({
        from: new Date('2026-11-01'),
        to: new Date('2026-11-30'),
      });
      expect(entries.some((e) => e.uuid === rec.uuid)).toBe(true);
      expect(entries.every((e) => e.status === VacationStatus.Approved)).toBe(true);
    });

    it('outToday returns approved requests covering today', async () => {
      const user = await seedUser('today');
      const decider = await seedDecider('todaydec');
      const today = new Date();
      const yesterday = addDays(today.toISOString().slice(0, 10), -1);
      const tomorrow = addDays(today.toISOString().slice(0, 10), 1);

      const rec = await hr.create({
        requesterUuid: user.uuid,
        type: VacationType.Vacation,
        startDate: new Date(yesterday),
        endDate: new Date(tomorrow),
      });
      await hr.approve(rec.uuid, { deciderUuid: decider.uuid });

      const out = await hr.outToday();
      expect(out.some((e) => e.uuid === rec.uuid)).toBe(true);
    });

    it('upcomingForUser returns empty array for unknown user', async () => {
      const res = await hr.upcomingForUser('00000000-0000-0000-0000-000000000000');
      expect(res).toEqual([]);
    });
  });
});
