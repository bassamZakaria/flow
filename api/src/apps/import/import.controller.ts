import { BadRequestException, Controller, Param, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import * as path from 'path';
import { ImportService } from './import.service';
import { getEnv } from '@/environments';
import { MinRole } from '@/apps/auth/workspace-scope.guard';
import { WorkspaceRole } from '@/common/enums/domain.enums';
import { CurrentUser, AuthenticatedUser } from '@/apps/auth/current-user.decorator';

const env = getEnv();

const ALLOWED_IMPORT_MIME = new Set<string>([
  'application/json',
  'text/json',
  'text/csv',
  'application/csv',
  'text/plain',
]);
const ALLOWED_IMPORT_EXT = new Set<string>(['.json', '.csv']);

function importFileFilter(
  _req: unknown,
  file: Express.Multer.File,
  cb: (err: Error | null, accept: boolean) => void,
): void {
  const mime = (file.mimetype || '').toLowerCase();
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!ALLOWED_IMPORT_EXT.has(ext) || !ALLOWED_IMPORT_MIME.has(mime)) {
    return cb(new BadRequestException(`Import file type not allowed: ${mime || ext || 'unknown'}`), false);
  }
  cb(null, true);
}

@ApiTags('import')
@Controller('workspaces/:workspaceUuid/import')
export class ImportController {
  constructor(private readonly importService: ImportService) {}

  @Post('clickup')
  @MinRole(WorkspaceRole.Owner)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024 },
      fileFilter: importFileFilter,
    }),
  )
  upload(
    @Param('workspaceUuid') workspaceUuid: string,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }
    if (!user?.workspaceId) {
      throw new BadRequestException('Workspace context missing');
    }
    return this.importService.importClickUp(file, {
      workspaceId: user.workspaceId,
      workspaceUuid,
    });
  }
}
