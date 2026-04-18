import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '@/apps/auth/jwt-auth.guard';
import { getEnv } from '@/environments';

@ApiTags('feature-flags')
@Controller('feature-flags')
export class FeatureFlagsController {
  @Public()
  @Get()
  getFlags() {
    const env = getEnv();
    return {
      authEnabled: env.FEATURE_AUTH_ENABLED,
      googleClientId: env.FEATURE_AUTH_ENABLED ? env.GOOGLE_CLIENT_ID : undefined,
      watchersEnabled: env.FEATURE_WATCHERS_ENABLED,
      checklistsEnabled: env.FEATURE_CHECKLISTS_ENABLED,
    };
  }
}
