import { Test, TestingModule } from '@nestjs/testing';
import { getDataSourceToken, getRepositoryToken } from '@nestjs/typeorm';

import { SavedReport } from '@/data-service/entities/report/saved-report.entity';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { UsersService } from '../users/users.service';

import { ReportsService } from './reports.service';
import { REPORT_DEFINITIONS } from './definitions/registry';
import { ReportDefinition } from './definitions/types';

const mockRepo = () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  save: jest.fn(),
  create: jest.fn(),
  remove: jest.fn(),
});

const mockService = (overrides: Record<string, unknown> = {}) => ({
  findByUuid: jest.fn().mockResolvedValue({ id: 1, uuid: 'ws-uuid' }),
  ...overrides,
});

const stubDefinition: ReportDefinition = {
  key: 'test-report',
  name: 'Test Report',
  description: 'For tests only',
  category: 'flow',
  defaultView: 'table',
  paramsSchema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      threshold: { type: 'number', minimum: 1, default: 24 },
    },
    required: ['threshold'],
  },
  defaultParams: { threshold: 24 },
  run: jest.fn().mockResolvedValue({
    key: 'test-report',
    generatedAt: 'overwritten',
    params: { threshold: 24 },
    shape: 'table',
    rows: [{ x: 1 }],
    meta: { totalCount: 1, durationMs: 0 },
  }),
};

describe('ReportsService', () => {
  let service: ReportsService;
  const managerQuery = jest.fn();
  const dataSourceMock = {
    manager: {},
    transaction: jest.fn(async (cb: (manager: unknown) => unknown) =>
      cb({ query: managerQuery }),
    ),
  };

  beforeAll(() => {
    REPORT_DEFINITIONS.push(stubDefinition);
  });

  afterAll(() => {
    const idx = REPORT_DEFINITIONS.indexOf(stubDefinition);
    if (idx >= 0) REPORT_DEFINITIONS.splice(idx, 1);
  });

  beforeEach(async () => {
    managerQuery.mockClear();
    dataSourceMock.transaction.mockClear();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReportsService,
        { provide: getRepositoryToken(SavedReport), useValue: mockRepo() },
        { provide: getDataSourceToken(), useValue: dataSourceMock },
        { provide: WorkspacesService, useValue: mockService() },
        { provide: UsersService, useValue: mockService({ findByUuid: jest.fn().mockResolvedValue({ id: 7, uuid: 'user-uuid' }) }) },
      ],
    }).compile();
    service = module.get(ReportsService);
  });

  describe('listDefinitions', () => {
    it('returns all registered report definitions', () => {
      const list = service.listDefinitions();
      expect(list.find((d) => d.key === 'test-report')).toBeDefined();
    });
  });

  describe('run', () => {
    it('throws when the report key is unknown', async () => {
      await expect(service.run('ws-uuid', 'no-such-report', {})).rejects.toThrow(/not found/i);
    });

    it('rejects params that fail JSON-schema validation', async () => {
      await expect(
        service.run('ws-uuid', 'test-report', { threshold: 'not-a-number-and-uncoercible' as unknown as number, extra: 'forbidden' }),
      ).rejects.toThrow(/Invalid report params/);
    });

    it('merges defaults, runs the definition, and stamps duration', async () => {
      const result = await service.run('ws-uuid', 'test-report', undefined);
      expect(result.key).toBe('test-report');
      expect(result.params).toEqual({ threshold: 24 });
      expect(result.meta?.durationMs).toBeGreaterThanOrEqual(0);
      expect(typeof result.generatedAt).toBe('string');
    });

    it('runs inside a transaction with a statement timeout', async () => {
      await service.run('ws-uuid', 'test-report', undefined);
      expect(dataSourceMock.transaction).toHaveBeenCalledTimes(1);
      expect(managerQuery).toHaveBeenCalledWith(`SET LOCAL statement_timeout = '15s'`);
    });
  });

  describe('createSaved', () => {
    it('rejects unknown keys', async () => {
      await expect(
        service.createSaved('ws-uuid', { key: 'no-such', name: 'x', params: {} }),
      ).rejects.toThrow(/not found/i);
    });
  });
});
