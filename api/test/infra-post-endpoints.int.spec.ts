import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { createTestApp } from './helpers/test-app';
import { UsersService } from '@/apps/users/users.service';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { ProjectsService } from '@/apps/projects/projects.service';
import { ProjectListsService } from '@/apps/projects/project-lists.service';
import { BoardsService } from '@/apps/boards/boards.service';
import { LabelsService } from '@/apps/labels/labels.service';
import { SpacesService } from '@/apps/spaces/spaces.service';
import { FoldersService } from '@/apps/spaces/folders.service';
import { SquadsService } from '@/apps/squads/squads.service';
import { TimeTrackingService } from '@/apps/time-tracking/time-tracking.service';
import { TasksService } from '@/apps/tasks/tasks.service';
import { Board } from '@/data-service/entities/board/board.entity';
import { BoardColumn } from '@/data-service/entities/board/board-column.entity';
import {
  ProjectStatus,
  SquadRole,
  TaskType,
  WorkspaceRole,
} from '@/common/enums/domain.enums';

describe('Infrastructure POST endpoints (integration)', () => {
  let app: INestApplication;
  let ds: DataSource;
  let users: UsersService;
  let workspaces: WorkspacesService;
  let projects: ProjectsService;
  let projectLists: ProjectListsService;
  let boards: BoardsService;
  let labels: LabelsService;
  let spaces: SpacesService;
  let folders: FoldersService;
  let squads: SquadsService;
  let timeTracking: TimeTrackingService;
  let tasks: TasksService;

  beforeAll(async () => {
    app = await createTestApp();
    ds = app.get(DataSource);
    users = app.get(UsersService);
    workspaces = app.get(WorkspacesService);
    projects = app.get(ProjectsService);
    projectLists = app.get(ProjectListsService);
    boards = app.get(BoardsService);
    labels = app.get(LabelsService);
    spaces = app.get(SpacesService);
    folders = app.get(FoldersService);
    squads = app.get(SquadsService);
    timeTracking = app.get(TimeTrackingService);
    tasks = app.get(TasksService);
  });

  afterAll(async () => {
    await app.close();
  });

  // ---------------------------------------------------------------------------
  // Users
  // ---------------------------------------------------------------------------
  describe('Users', () => {
    it('creates a user with email, firstName, lastName', async () => {
      const user = await users.create({
        email: 'alice@infra.test',
        firstName: 'Alice',
        lastName: 'Infra',
      });

      expect(user.uuid).toBeDefined();
      expect(user.email).toBe('alice@infra.test');
      expect(user.firstName).toBe('Alice');
      expect(user.lastName).toBe('Infra');
      expect(user.isActive).toBe(true);
    });

    it('rejects duplicate email with conflict', async () => {
      await users.create({
        email: 'dupe@infra.test',
        firstName: 'First',
        lastName: 'User',
      });

      await expect(
        users.create({ email: 'dupe@infra.test', firstName: 'Second', lastName: 'User' }),
      ).rejects.toThrow(/already exists/);
    });
  });

  // ---------------------------------------------------------------------------
  // Workspaces
  // ---------------------------------------------------------------------------
  describe('Workspaces', () => {
    it('creates a workspace with auto-generated slug', async () => {
      const owner = await users.create({
        email: 'ws-owner@infra.test',
        firstName: 'WS',
        lastName: 'Owner',
      });
      const ws = await workspaces.create({ name: 'My Workspace', ownerUuid: owner.uuid });

      expect(ws.uuid).toBeDefined();
      expect(ws.name).toBe('My Workspace');
      expect(ws.slug).toBe('my-workspace');
    });

    it('stores a custom slug when provided', async () => {
      const owner = await users.create({
        email: 'ws-slug@infra.test',
        firstName: 'WS',
        lastName: 'Slug',
      });
      const ws = await workspaces.create({
        name: 'Slug Test',
        ownerUuid: owner.uuid,
        slug: 'custom-slug',
      });

      expect(ws.slug).toBe('custom-slug');
    });

    it('auto-creates a default "General" space on workspace creation', async () => {
      const owner = await users.create({
        email: 'ws-default-space@infra.test',
        firstName: 'WS',
        lastName: 'Default',
      });
      const ws = await workspaces.create({
        name: 'Default Space WS',
        ownerUuid: owner.uuid,
      });

      const result = await spaces.listForWorkspace(ws.uuid, {
        page: 1,
        pageSize: 10,
        skip: 0,
        take: 10,
      });
      expect(result.items).toHaveLength(1);
      expect(result.items[0].name).toBe('General');
    });
  });

  // ---------------------------------------------------------------------------
  // Workspace Members
  // ---------------------------------------------------------------------------
  describe('Workspace Members', () => {
    it('adds a member to a workspace', async () => {
      const owner = await users.create({
        email: 'wm-owner@infra.test',
        firstName: 'WM',
        lastName: 'Owner',
      });
      const member = await users.create({
        email: 'wm-member@infra.test',
        firstName: 'WM',
        lastName: 'Member',
      });
      const ws = await workspaces.create({ name: 'WM Workspace', ownerUuid: owner.uuid });

      const result = await workspaces.addMember(ws.uuid, {
        userUuid: member.uuid,
        role: WorkspaceRole.Member,
      });

      expect(result).toBeDefined();
      expect(result.role).toBe(WorkspaceRole.Member);
    });

    it('rejects adding a duplicate member', async () => {
      const owner = await users.create({
        email: 'wm-dup-owner@infra.test',
        firstName: 'WM',
        lastName: 'DupOwner',
      });
      const member = await users.create({
        email: 'wm-dup-member@infra.test',
        firstName: 'WM',
        lastName: 'DupMember',
      });
      const ws = await workspaces.create({ name: 'WM Dup Workspace', ownerUuid: owner.uuid });

      await workspaces.addMember(ws.uuid, {
        userUuid: member.uuid,
        role: WorkspaceRole.Member,
      });

      await expect(
        workspaces.addMember(ws.uuid, { userUuid: member.uuid, role: WorkspaceRole.Member }),
      ).rejects.toThrow(/already a member/);
    });
  });

  // ---------------------------------------------------------------------------
  // Projects
  // ---------------------------------------------------------------------------
  describe('Projects', () => {
    it('creates a project with a default board auto-created', async () => {
      const owner = await users.create({
        email: 'proj-owner@infra.test',
        firstName: 'Proj',
        lastName: 'Owner',
      });
      const ws = await workspaces.create({ name: 'Proj Workspace', ownerUuid: owner.uuid });
      const wsSpaces = await spaces.listForWorkspace(ws.uuid, {
        page: 1, pageSize: 10, skip: 0, take: 10,
      });
      const defaultSpace = wsSpaces.items[0];
      const project = await projects.create({
        workspaceUuid: ws.uuid,
        name: 'Alpha',
        key: 'ALP',
        spaceUuid: defaultSpace.uuid,
      });

      expect(project.uuid).toBeDefined();
      expect(project.name).toBe('Alpha');
      expect(project.key).toBe('ALP');
      expect(project.defaultBoardId).toBeTruthy();

      const boardRows = await ds
        .getRepository(Board)
        .find({ where: { projectId: project.id } });
      expect(boardRows.length).toBeGreaterThanOrEqual(1);

      const defaultBoard = boardRows.find((b) => b.isDefault);
      expect(defaultBoard).toBeDefined();

      const columns = await ds
        .getRepository(BoardColumn)
        .find({ where: { boardId: defaultBoard!.id }, order: { position: 'ASC' } });
      expect(columns).toHaveLength(4);
    });

    it('has status ACTIVE and taskSequence 0 on creation', async () => {
      const owner = await users.create({
        email: 'proj-status@infra.test',
        firstName: 'Proj',
        lastName: 'Status',
      });
      const ws = await workspaces.create({ name: 'PS Workspace', ownerUuid: owner.uuid });
      const wsSpaces = await spaces.listForWorkspace(ws.uuid, {
        page: 1, pageSize: 10, skip: 0, take: 10,
      });
      const defaultSpace = wsSpaces.items[0];
      const project = await projects.create({
        workspaceUuid: ws.uuid,
        name: 'Beta',
        key: 'BET',
        spaceUuid: defaultSpace.uuid,
      });

      expect(project.status).toBe(ProjectStatus.Active);
      expect(project.taskSequence).toBe(0);
    });

    it('rejects project creation when spaceUuid is missing', async () => {
      const owner = await users.create({
        email: 'proj-nospace@infra.test',
        firstName: 'Proj',
        lastName: 'NoSpace',
      });
      const ws = await workspaces.create({
        name: 'NoSpace Workspace',
        ownerUuid: owner.uuid,
      });

      await expect(
        projects.create({ workspaceUuid: ws.uuid, name: 'Gamma', key: 'GAM' } as unknown as never),
      ).rejects.toBeDefined();
    });

    it('rejects project creation when spaceUuid belongs to another workspace', async () => {
      const owner = await users.create({
        email: 'proj-crossws@infra.test',
        firstName: 'Proj',
        lastName: 'CrossWs',
      });
      const wsA = await workspaces.create({ name: 'WS A', ownerUuid: owner.uuid });
      const wsB = await workspaces.create({ name: 'WS B', ownerUuid: owner.uuid });

      const wsBSpaces = await spaces.listForWorkspace(wsB.uuid, {
        page: 1, pageSize: 10, skip: 0, take: 10,
      });
      const foreignSpace = wsBSpaces.items[0];

      await expect(
        projects.create({
          workspaceUuid: wsA.uuid,
          name: 'CrossWs',
          key: 'XWS',
          spaceUuid: foreignSpace.uuid,
        }),
      ).rejects.toThrow(/workspace/i);
    });
  });

  // ---------------------------------------------------------------------------
  // Project Lists
  // ---------------------------------------------------------------------------
  describe('Project Lists', () => {
    it('creates a list for a project', async () => {
      const owner = await users.create({
        email: 'list-owner@infra.test',
        firstName: 'List',
        lastName: 'Owner',
      });
      const ws = await workspaces.create({ name: 'List Workspace', ownerUuid: owner.uuid });
      const wsSpaces = await spaces.listForWorkspace(ws.uuid, {
        page: 1, pageSize: 10, skip: 0, take: 10,
      });
      const defaultSpace = wsSpaces.items[0];
      const project = await projects.create({
        workspaceUuid: ws.uuid,
        spaceUuid: defaultSpace.uuid,
        name: 'ListProj',
        key: 'LST',
      });

      const list = await projectLists.create(project.uuid, { name: 'Sprint 1' });

      expect(list.uuid).toBeDefined();
      expect(list.name).toBe('Sprint 1');
      expect(list.position).toBe(0);
    });
  });

  // ---------------------------------------------------------------------------
  // Boards
  // ---------------------------------------------------------------------------
  describe('Boards', () => {
    let projectUuid: string;
    let boardUuid: string;

    beforeAll(async () => {
      const owner = await users.create({
        email: 'board-owner@infra.test',
        firstName: 'Board',
        lastName: 'Owner',
      });
      const ws = await workspaces.create({ name: 'Board Workspace', ownerUuid: owner.uuid });
      const wsSpaces = await spaces.listForWorkspace(ws.uuid, {
        page: 1, pageSize: 10, skip: 0, take: 10,
      });
      const defaultSpace = wsSpaces.items[0];
      const project = await projects.create({
        workspaceUuid: ws.uuid,
        spaceUuid: defaultSpace.uuid,
        name: 'BoardProj',
        key: 'BRD',
      });
      projectUuid = project.uuid;
    });

    it('creates a board for a project', async () => {
      const board = await boards.create({ projectUuid, name: 'Sprint Board' });

      expect(board.uuid).toBeDefined();
      expect(board.name).toBe('Sprint Board');
      boardUuid = board.uuid;
    });

    it('adds a column with auto-position', async () => {
      const col = await boards.addColumn(boardUuid, { name: 'Testing' });

      expect(col.uuid).toBeDefined();
      expect(col.name).toBe('Testing');
      expect(col.position).toBeGreaterThanOrEqual(0);
    });
  });

  // ---------------------------------------------------------------------------
  // Board Column Reorder
  // ---------------------------------------------------------------------------
  describe('Board Column Reorder', () => {
    it('reorders columns and updates positions', async () => {
      const owner = await users.create({
        email: 'reorder-owner@infra.test',
        firstName: 'Reorder',
        lastName: 'Owner',
      });
      const ws = await workspaces.create({ name: 'Reorder Workspace', ownerUuid: owner.uuid });
      const wsSpaces = await spaces.listForWorkspace(ws.uuid, {
        page: 1, pageSize: 10, skip: 0, take: 10,
      });
      const defaultSpace = wsSpaces.items[0];
      const project = await projects.create({
        workspaceUuid: ws.uuid,
        spaceUuid: defaultSpace.uuid,
        name: 'ReorderProj',
        key: 'ROR',
      });

      const board = await boards.create({ projectUuid: project.uuid, name: 'Reorder Board' });
      const col1 = await boards.addColumn(board.uuid, { name: 'Col A' });
      const col2 = await boards.addColumn(board.uuid, { name: 'Col B' });
      const col3 = await boards.addColumn(board.uuid, { name: 'Col C' });

      const reversed = await boards.reorderColumns(board.uuid, {
        ids: [col3.uuid, col2.uuid, col1.uuid],
      });

      expect(reversed[0].name).toBe('Col C');
      expect(reversed[0].position).toBe(0);
      expect(reversed[1].name).toBe('Col B');
      expect(reversed[1].position).toBe(1);
      expect(reversed[2].name).toBe('Col A');
      expect(reversed[2].position).toBe(2);
    });
  });

  // ---------------------------------------------------------------------------
  // Labels
  // ---------------------------------------------------------------------------
  describe('Labels', () => {
    let workspaceUuid: string;

    beforeAll(async () => {
      const owner = await users.create({
        email: 'label-owner@infra.test',
        firstName: 'Label',
        lastName: 'Owner',
      });
      const ws = await workspaces.create({ name: 'Label Workspace', ownerUuid: owner.uuid });
      workspaceUuid = ws.uuid;
    });

    it('creates a label with name and color', async () => {
      const label = await labels.create(workspaceUuid, { name: 'Bug', color: '#EF4444' });

      expect(label.uuid).toBeDefined();
      expect(label.name).toBe('Bug');
      expect(label.color).toBe('#EF4444');
    });

    it('creates a label without color and gets a default', async () => {
      const label = await labels.create(workspaceUuid, { name: 'Feature' });

      expect(label.uuid).toBeDefined();
      expect(label.name).toBe('Feature');
      expect(label.color).toBeDefined();
    });
  });

  // ---------------------------------------------------------------------------
  // Spaces
  // ---------------------------------------------------------------------------
  describe('Spaces', () => {
    it('creates a space with name and workspaceUuid', async () => {
      const owner = await users.create({
        email: 'space-owner@infra.test',
        firstName: 'Space',
        lastName: 'Owner',
      });
      const ws = await workspaces.create({ name: 'Space Workspace', ownerUuid: owner.uuid });

      const space = await spaces.create({ workspaceUuid: ws.uuid, name: 'Engineering' });

      expect(space.uuid).toBeDefined();
      expect(space.name).toBe('Engineering');
      expect(space.position).toBe(1);
    });
  });

  // ---------------------------------------------------------------------------
  // Space deletion guard
  // ---------------------------------------------------------------------------
  describe('Space deletion guard', () => {
    it('blocks deletion when a space has projects', async () => {
      const owner = await users.create({
        email: 'space-delete-proj@infra.test',
        firstName: 'Space',
        lastName: 'DelProj',
      });
      const ws = await workspaces.create({ name: 'SDP WS', ownerUuid: owner.uuid });
      const wsSpaces = await spaces.listForWorkspace(ws.uuid, {
        page: 1, pageSize: 10, skip: 0, take: 10,
      });
      const space = wsSpaces.items[0];
      await projects.create({
        workspaceUuid: ws.uuid,
        spaceUuid: space.uuid,
        name: 'Blocker',
        key: 'BLK',
      });

      await expect(spaces.remove(space.uuid)).rejects.toThrow(/projects or folders/i);
    });

    it('blocks deletion when a space has folders', async () => {
      const owner = await users.create({
        email: 'space-delete-folder@infra.test',
        firstName: 'Space',
        lastName: 'DelFolder',
      });
      const ws = await workspaces.create({ name: 'SDF WS', ownerUuid: owner.uuid });
      const wsSpaces = await spaces.listForWorkspace(ws.uuid, {
        page: 1, pageSize: 10, skip: 0, take: 10,
      });
      const space = wsSpaces.items[0];
      await folders.create(space.uuid, { name: 'A folder' });

      await expect(spaces.remove(space.uuid)).rejects.toThrow(/projects or folders/i);
    });

    it('allows deletion when the space is empty', async () => {
      const owner = await users.create({
        email: 'space-delete-empty@infra.test',
        firstName: 'Space',
        lastName: 'DelEmpty',
      });
      const ws = await workspaces.create({ name: 'SDE WS', ownerUuid: owner.uuid });
      const created = await spaces.create({
        workspaceUuid: ws.uuid,
        name: 'Empty',
      });

      await expect(spaces.remove(created.uuid)).resolves.toBeUndefined();
    });
  });

  // ---------------------------------------------------------------------------
  // Folders
  // ---------------------------------------------------------------------------
  describe('Folders', () => {
    it('creates a folder in a space', async () => {
      const owner = await users.create({
        email: 'folder-owner@infra.test',
        firstName: 'Folder',
        lastName: 'Owner',
      });
      const ws = await workspaces.create({ name: 'Folder Workspace', ownerUuid: owner.uuid });
      const space = await spaces.create({ workspaceUuid: ws.uuid, name: 'Dev' });

      const folder = await folders.create(space.uuid, { name: 'Backend' });

      expect(folder.uuid).toBeDefined();
      expect(folder.name).toBe('Backend');
      expect(folder.position).toBe(0);
    });
  });

  // ---------------------------------------------------------------------------
  // Squads
  // ---------------------------------------------------------------------------
  describe('Squads', () => {
    let workspaceUuid: string;

    beforeAll(async () => {
      const owner = await users.create({
        email: 'squad-owner@infra.test',
        firstName: 'Squad',
        lastName: 'Owner',
      });
      const ws = await workspaces.create({ name: 'Squad Workspace', ownerUuid: owner.uuid });
      workspaceUuid = ws.uuid;
    });

    it('creates a squad', async () => {
      const squad = await squads.create({ name: 'Platform', workspaceUuid });

      expect(squad.uuid).toBeDefined();
      expect(squad.name).toBe('Platform');
    });

    it('adds a member with default role MEMBER', async () => {
      const squad = await squads.create({ name: 'Frontend', workspaceUuid });
      const member = await users.create({
        email: 'squad-member@infra.test',
        firstName: 'Squad',
        lastName: 'Member',
      });

      const sm = await squads.addMember(squad.uuid, { userUuid: member.uuid });

      expect(sm.role).toBe(SquadRole.Member);
    });

    it('adds a member with explicit role LEAD', async () => {
      const squad = await squads.create({ name: 'Backend', workspaceUuid });
      const lead = await users.create({
        email: 'squad-lead@infra.test',
        firstName: 'Squad',
        lastName: 'Lead',
      });

      const sm = await squads.addMember(squad.uuid, {
        userUuid: lead.uuid,
        role: SquadRole.Lead,
      });

      expect(sm.role).toBe(SquadRole.Lead);
    });
  });

  // ---------------------------------------------------------------------------
  // Time Tracking
  // ---------------------------------------------------------------------------
  describe('Time Tracking', () => {
    let userUuid: string;
    let taskUuid: string;

    beforeAll(async () => {
      const owner = await users.create({
        email: 'tt-owner@infra.test',
        firstName: 'TT',
        lastName: 'Owner',
      });
      userUuid = owner.uuid;
      const ws = await workspaces.create({ name: 'TT Workspace', ownerUuid: owner.uuid });
      const wsSpaces = await spaces.listForWorkspace(ws.uuid, {
        page: 1, pageSize: 10, skip: 0, take: 10,
      });
      const defaultSpace = wsSpaces.items[0];
      const project = await projects.create({
        workspaceUuid: ws.uuid,
        spaceUuid: defaultSpace.uuid,
        name: 'TT Project',
        key: 'TTP',
      });
      const task = await tasks.create({
        projectUuid: project.uuid,
        title: 'Timer Task',
        type: TaskType.Task,
      });
      taskUuid = task.uuid;
    });

    it('starts a timer with startTime and no endTime', async () => {
      const entry = await timeTracking.startTimer({ taskUuid, userUuid });

      expect(entry.uuid).toBeDefined();
      expect(entry.startTime).toBeDefined();
      expect(entry.endTime).toBeNull();
      expect(entry.isManual).toBe(false);
    });

    it('stops a timer and sets endTime', async () => {
      const entry = await timeTracking.startTimer({ taskUuid, userUuid });
      const stopped = await timeTracking.stopTimer(entry.uuid);

      expect(stopped.endTime).toBeDefined();
      expect(stopped.endTime).not.toBeNull();
      expect(stopped.durationMinutes).toBeGreaterThanOrEqual(1);
    });

    it('creates a manual entry with valid times', async () => {
      const now = new Date();
      const start = new Date(now.getTime() - 60 * 60 * 1000); // 1 hour ago
      const end = now;

      const entry = await timeTracking.createManual({
        taskUuid,
        userUuid,
        startTime: start,
        endTime: end,
        description: 'Worked on feature',
      } as any);

      expect(entry.uuid).toBeDefined();
      expect(entry.isManual).toBe(true);
      expect(entry.durationMinutes).toBe(60);
      expect(entry.description).toBe('Worked on feature');
    });

    it('rejects manual entry with endTime before startTime', async () => {
      const now = new Date();
      const start = now;
      const end = new Date(now.getTime() - 60 * 60 * 1000); // 1 hour ago

      await expect(
        timeTracking.createManual({
          taskUuid,
          userUuid,
          startTime: start,
          endTime: end,
        } as any),
      ).rejects.toThrow(/endTime must be after startTime/);
    });
  });
});
