import { AgentKeyAllowed, UserScoped } from '@/apps/auth/workspace-scope.guard';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import { TasksService } from './tasks.service';
import { DeployTaskDto } from './dtos/request-dtos/deploy-task.dto';
import {
  AddWatcherDto,
  BulkMoveTasksDto,
  BulkRemoveTasksDto,
  BulkUpdateTasksDto,
  CreateChecklistDto,
  CreateChecklistItemDto,
  CreateCommentDto,
  CreateDependencyDto,
  CreateRelationshipDto,
  CreateTaskDto,
  ListTasksDto,
  MoveTaskDto,
  TransitionTaskDto,
  UpdateChecklistItemDto,
  UpdateCommentDto,
  UpdateTaskDto,
} from './dtos/request-dtos/task.dto';
import { getEnv } from '@/environments';
import { RequirePermission } from '@/apps/auth/require-permission.decorator';
import { CurrentUser, AuthenticatedUser } from '@/apps/auth/current-user.decorator';
import { PermissionKey } from '@/common/enums/permission.enums';
import { WorkspaceRole } from '@/common/enums/domain.enums';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { PermissionsService } from '@/apps/permissions/permissions.service';
import { diskStorage } from 'multer';
import * as path from 'path';
import * as fs from 'fs';
import { v4 as uuidv4 } from 'uuid';

const env = getEnv();
const uploadsDir = path.resolve(env.UPLOAD_DIR);
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const ALLOWED_UPLOAD_MIME = new Set<string>([
  'application/pdf',
  'application/zip',
  'application/json',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  // image/svg+xml intentionally excluded — SVGs can carry inline <script>.
  'text/plain',
  'text/csv',
  'text/markdown',
  'video/mp4',
  'video/webm',
]);

const ALLOWED_UPLOAD_EXT = new Set<string>([
  '.pdf', '.zip', '.json', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
  '.png', '.jpg', '.jpeg', '.gif', '.webp',
  // .svg intentionally excluded — see ALLOWED_UPLOAD_MIME comment.
  '.txt', '.csv', '.md',
  '.mp4', '.webm',
]);

/** Trim path-traversal/null-bytes/separators out of a user-supplied filename. */
function sanitizeUploadFilename(originalName: string): string {
  const base = path.basename(originalName).replace(/\0/g, '');
  // Collapse anything that isn't a safe filename char.
  const cleaned = base.replace(/[^A-Za-z0-9._\-\s]/g, '_').slice(0, 200);
  return cleaned || 'upload';
}

function uploadFileFilter(
  _req: unknown,
  file: Express.Multer.File,
  cb: (err: Error | null, accept: boolean) => void,
): void {
  const mime = (file.mimetype || '').toLowerCase();
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!ALLOWED_UPLOAD_MIME.has(mime) || !ALLOWED_UPLOAD_EXT.has(ext)) {
    return cb(new BadRequestException(`File type not allowed: ${mime || ext || 'unknown'}`), false);
  }
  cb(null, true);
}

@ApiTags('tasks')
@Controller()
export class TasksController {
  constructor(
    private readonly tasksService: TasksService,
    private readonly permissions: PermissionsService,
  ) {}

  @AgentKeyAllowed()
  @Post('tasks')
  @RequirePermission(PermissionKey.TasksCreate)
  create(@Body() dto: CreateTaskDto, @CurrentUser() user?: AuthenticatedUser) {
    // Actor is the authenticated caller — never trust a client-supplied
    // creatorUuid (would let a member forge tasks as someone else).
    return this.tasksService.create({ ...dto, creatorUuid: user?.sub ?? dto.creatorUuid });
  }

  // Bulk routes MUST precede the `tasks/:uuid` routes below: Nest matches in
  // declaration order, so `tasks/:uuid` would otherwise capture "bulk" as the
  // uuid and shadow the bulk delete/move handlers (they'd 404).
  @UserScoped()
  @Post('tasks/bulk')
  bulk(@Body() dto: BulkUpdateTasksDto, @CurrentUser() user?: AuthenticatedUser) {
    return this.tasksService.bulkUpdate(dto, user?.sub);
  }

  @UserScoped()
  @Delete('tasks/bulk')
  async bulkRemove(@Body() dto: BulkRemoveTasksDto, @CurrentUser() user?: AuthenticatedUser) {
    const count = await this.tasksService.bulkRemove(dto.uuids, user?.sub);
    return { removed: count };
  }

  @UserScoped()
  @Post('tasks/bulk/move')
  async bulkMove(@Body() dto: BulkMoveTasksDto, @CurrentUser() user?: AuthenticatedUser) {
    const count = await this.tasksService.bulkMove(dto, user?.sub);
    return { moved: count };
  }

  @AgentKeyAllowed()
  @Get('workspaces/:workspaceUuid/search')
  globalSearch(@Query('q') q: string, @CurrentUser() user?: AuthenticatedUser) {
    if (!user?.workspaceId) return { tasks: [], projects: [], comments: [] };
    return this.tasksService.globalSearch(q, user.workspaceId, user);
  }

  @Get('projects/:projectUuid/tasks')
  listForProject(
    @Param('projectUuid') projectUuid: string,
    @Query() dto: ListTasksDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.tasksService.listForProject(projectUuid, dto, user?.sub);
  }

  @AgentKeyAllowed()
  @Get('workspaces/:workspaceUuid/tasks')
  listForWorkspace(
    @Param('workspaceUuid') workspaceUuid: string,
    @Query() dto: ListTasksDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.tasksService.listForWorkspace(workspaceUuid, dto, user?.sub, user);
  }

  @Get('projects/:projectUuid/tasks/preset-counts')
  presetCountsForProject(
    @Param('projectUuid') projectUuid: string,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.tasksService.presetCountsForProject(projectUuid, user?.sub);
  }

  @Get('workspaces/:workspaceUuid/tasks/preset-counts')
  presetCountsForWorkspace(
    @Param('workspaceUuid') workspaceUuid: string,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.tasksService.presetCountsForWorkspace(workspaceUuid, user?.sub, user);
  }

  @AgentKeyAllowed()
  @Get('tasks/:uuid')
  findOne(@Param('uuid') uuid: string, @CurrentUser() user?: AuthenticatedUser) {
    return this.tasksService.findHydrated(uuid, user);
  }

  @Get('tasks/:uuid/derived-assignees')
  getDerivedAssignees(@Param('uuid') uuid: string) {
    return this.tasksService.getDerivedAssignees(uuid);
  }

  @AgentKeyAllowed()
  @Patch('tasks/:uuid')
  @RequirePermission(PermissionKey.TasksEdit)
  update(@Param('uuid') uuid: string, @Body() dto: UpdateTaskDto) {
    return this.tasksService.update(uuid, dto);
  }

  @Delete('tasks/:uuid')
  @HttpCode(204)
  @RequirePermission(PermissionKey.TasksDelete)
  async remove(@Param('uuid') uuid: string) {
    await this.tasksService.remove(uuid);
    return null;
  }

  @Post('tasks/:uuid/restore')
  async restore(@Param('uuid') uuid: string) {
    return this.tasksService.restore(uuid);
  }

  @Get('projects/:projectUuid/trash')
  listTrash(@Param('projectUuid') projectUuid: string) {
    return this.tasksService.listRecentlyDeleted(projectUuid);
  }

  @Delete('tasks/:uuid/permanent')
  @HttpCode(204)
  async removePermanently(@Param('uuid') uuid: string) {
    await this.tasksService.removePermanently(uuid);
    return null;
  }

  @Get('tasks/:uuid/subtasks')
  listSubtasks(@Param('uuid') uuid: string, @CurrentUser() user?: AuthenticatedUser) {
    return this.tasksService.listSubtasks(uuid, user);
  }

  @Post('tasks/:uuid/move')
  move(@Param('uuid') uuid: string, @Body() dto: MoveTaskDto) {
    return this.tasksService.move(uuid, dto);
  }

  @Post('tasks/:uuid/convert-to-epic')
  convertToEpic(@Param('uuid') uuid: string) {
    return this.tasksService.convertToEpic(uuid);
  }

  // ---------- Lifecycle ----------
  @AgentKeyAllowed()
  @Get('tasks/:uuid/lifecycle')
  getLifecycle(@Param('uuid') uuid: string) {
    return this.tasksService.getLifecycleSteps(uuid);
  }

  @AgentKeyAllowed()
  @Post('tasks/:uuid/lifecycle/transition')
  @RequirePermission(PermissionKey.TasksStatus)
  async transitionLifecycle(
    @Param('uuid') uuid: string,
    @Body() body: TransitionTaskDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    const override = body.override === true;
    const canOverride = override && !!user?.workspaceId && !!user.workspaceRole
      && await this.permissions.canByWorkspaceId(user.workspaceId, user.workspaceRole as WorkspaceRole, PermissionKey.WorkflowsManage);
    if (override && !canOverride) {
      ExceptionUtility.forbidden('Overriding workflow connections needs the "Manage workflows" permission');
    }
    return this.tasksService.transitionLifecycle(uuid, body.toStep, { override });
  }

  @Post('tasks/:uuid/lifecycle/deploy')
  deploy(@Param('uuid') uuid: string, @Body() body: DeployTaskDto) {
    return this.tasksService.deployTask(uuid, body);
  }

  @Post('tasks/:uuid/lifecycle/dev-attempt')
  setCurrentDevAttempt(@Param('uuid') uuid: string, @Body() body: { attempt: number }) {
    return this.tasksService.setCurrentDevAttempt(uuid, body.attempt);
  }

  @Get('tasks/:uuid/lifecycle/log')
  getLifecycleLog(@Param('uuid') uuid: string) {
    return this.tasksService.getLifecycleLog(uuid);
  }

  @Patch('lifecycle-steps/:uuid')
  @RequirePermission(PermissionKey.TasksAssign)
  updateLifecycleStep(
    @Param('uuid') uuid: string,
    @Body() body: { assigneeUuids?: string[]; estimatedMinutes?: number },
  ) {
    return this.tasksService.updateLifecycleStep(uuid, body);
  }

  @AgentKeyAllowed()
  @Post('lifecycle-steps/:uuid/start')
  @RequirePermission(PermissionKey.TasksStatus)
  startLifecycleStep(@Param('uuid') uuid: string) {
    return this.tasksService.startLifecycleStep(uuid);
  }

  // ---------- Comments ----------
  @AgentKeyAllowed()
  @Get('tasks/:uuid/comments')
  listComments(@Param('uuid') uuid: string) {
    return this.tasksService.listComments(uuid);
  }

  @AgentKeyAllowed()
  @Post('tasks/:uuid/comments')
  @RequirePermission(PermissionKey.CommentsWrite)
  addComment(
    @Param('uuid') uuid: string,
    @Body() dto: CreateCommentDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    // Author is the authenticated caller, never a client-supplied authorUuid.
    return this.tasksService.addComment(uuid, { ...dto, authorUuid: user?.sub ?? dto.authorUuid });
  }

  @Patch('comments/:uuid')
  updateComment(@Param('uuid') uuid: string, @Body() dto: UpdateCommentDto, @CurrentUser() user?: AuthenticatedUser) {
    return this.tasksService.updateComment(uuid, dto, user?.sub);
  }

  @Delete('comments/:uuid')
  @HttpCode(204)
  @RequirePermission(PermissionKey.CommentsDeleteOthers)
  async removeComment(@Param('uuid') uuid: string) {
    await this.tasksService.removeComment(uuid);
    return null;
  }

  // ---------- Attachments ----------
  @Get('tasks/:uuid/attachments')
  @RequirePermission(PermissionKey.TasksEdit)
  listAttachments(@Param('uuid') uuid: string) {
    return this.tasksService.listAttachments(uuid);
  }

  @Post('tasks/:uuid/attachments')
  @RequirePermission(PermissionKey.TasksEdit)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: uploadsDir,
        filename: (_, file, cb) => {
          const ext = path.extname(file.originalname || '').toLowerCase();
          const safeExt = ALLOWED_UPLOAD_EXT.has(ext) ? ext : '';
          cb(null, `${uuidv4()}${safeExt}`);
        },
      }),
      limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024 },
      fileFilter: uploadFileFilter,
    }),
  )
  addAttachment(
    @Param('uuid') uuid: string,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }
    if (!user?.sub) {
      throw new BadRequestException('Authentication required');
    }
    return this.tasksService.addAttachment(uuid, {
      fileName: sanitizeUploadFilename(file.originalname),
      fileUrl: `/uploads/${file.filename}`,
      fileSize: file.size,
      mimeType: file.mimetype,
      uploaderUuid: user.sub,
    });
  }

  @Delete('attachments/:uuid')
  @HttpCode(204)
  @RequirePermission(PermissionKey.TasksEdit)
  async removeAttachment(@Param('uuid') uuid: string) {
    await this.tasksService.removeAttachment(uuid);
    return null;
  }

  // ---------- Checklists ----------
  @Get('tasks/:uuid/checklists')
  listChecklists(@Param('uuid') uuid: string) {
    return this.tasksService.listChecklists(uuid);
  }

  @Post('tasks/:uuid/checklists')
  addChecklist(@Param('uuid') uuid: string, @Body() dto: CreateChecklistDto) {
    return this.tasksService.addChecklist(uuid, dto);
  }

  @Delete('checklists/:uuid')
  @HttpCode(204)
  async removeChecklist(@Param('uuid') uuid: string) {
    await this.tasksService.removeChecklist(uuid);
    return null;
  }

  @Post('checklists/:uuid/items')
  addChecklistItem(@Param('uuid') uuid: string, @Body() dto: CreateChecklistItemDto) {
    return this.tasksService.addChecklistItem(uuid, dto);
  }

  @Patch('checklist-items/:uuid')
  updateChecklistItem(@Param('uuid') uuid: string, @Body() dto: UpdateChecklistItemDto) {
    return this.tasksService.updateChecklistItem(uuid, dto);
  }

  @Delete('checklist-items/:uuid')
  @HttpCode(204)
  async removeChecklistItem(@Param('uuid') uuid: string) {
    await this.tasksService.removeChecklistItem(uuid);
    return null;
  }

  // ---------- Relationships (linked tasks) ----------
  @Get('tasks/:uuid/relationships')
  listRelationships(@Param('uuid') uuid: string, @CurrentUser() user?: AuthenticatedUser) {
    return this.tasksService.listRelationships(uuid, user);
  }

  @Post('tasks/:uuid/relationships')
  addRelationship(@Param('uuid') uuid: string, @Body() dto: CreateRelationshipDto) {
    return this.tasksService.addRelationship(uuid, dto);
  }

  @Delete('relationships/:uuid')
  @HttpCode(204)
  async removeRelationship(@Param('uuid') uuid: string) {
    await this.tasksService.removeRelationship(uuid);
    return null;
  }

  // ---------- Dependencies ----------
  @Get('tasks/:uuid/dependencies')
  listDependencies(@Param('uuid') uuid: string, @CurrentUser() user?: AuthenticatedUser) {
    return this.tasksService.listDependencies(uuid, user);
  }

  @Post('tasks/:uuid/dependencies')
  @RequirePermission(PermissionKey.TasksDependencies)
  addDependency(@Param('uuid') uuid: string, @Body() dto: CreateDependencyDto) {
    return this.tasksService.addDependency(uuid, dto);
  }

  @Delete('dependencies/:uuid')
  @HttpCode(204)
  @RequirePermission(PermissionKey.TasksDependencies)
  async removeDependency(@Param('uuid') uuid: string) {
    await this.tasksService.removeDependency(uuid);
    return null;
  }

  // ---------- Watchers ----------
  @Get('tasks/:uuid/watchers')
  listWatchers(@Param('uuid') uuid: string) {
    return this.tasksService.listWatchers(uuid);
  }

  @Post('tasks/:uuid/watchers')
  addWatcher(@Param('uuid') uuid: string, @Body() dto: AddWatcherDto) {
    return this.tasksService.addWatcher(uuid, dto.userUuid);
  }

  @Delete('tasks/:uuid/watchers/:userUuid')
  @HttpCode(204)
  async removeWatcher(@Param('uuid') uuid: string, @Param('userUuid') userUuid: string) {
    await this.tasksService.removeWatcher(uuid, userUuid);
    return null;
  }
}
