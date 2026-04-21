import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '@/apps/auth/jwt-auth.guard';
import { FeatureFlagsService } from './feature-flags.service';

@ApiTags('feature-flags')
@Controller('feature-flags')
export class FeatureFlagsController {
  constructor(private readonly service: FeatureFlagsService) {}

  @Public()
  @Get()
  getFlags() {
    return {
      ...this.service.getEffective(),
      googleClientId: this.service.getGoogleClientId(),
    };
  }
}
