import { Body, Controller, Delete, Get, Headers, HttpCode, Param, Post, RawBodyRequest, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PullRequestsService, GitHubPrPayload } from './pull-requests.service';
import { Public } from '@/apps/auth/jwt-auth.guard';
import { getEnv } from '@/environments';
import { createHmac, timingSafeEqual } from 'crypto';
import { Request } from 'express';

@ApiTags('pull-requests')
@Controller()
export class PullRequestsController {
  constructor(private readonly prService: PullRequestsService) {}

  @Get('tasks/:taskUuid/pull-requests')
  list(@Param('taskUuid') taskUuid: string) {
    return this.prService.listForTask(taskUuid);
  }

  @Post('tasks/:taskUuid/pull-requests')
  add(@Param('taskUuid') taskUuid: string, @Body() body: { url: string }) {
    return this.prService.addToTask(taskUuid, body.url);
  }

  @Delete('pull-requests/:uuid')
  @HttpCode(204)
  async remove(@Param('uuid') uuid: string) {
    await this.prService.removeFromTask(uuid);
    return null;
  }

  @Public()
  @Post('webhooks/github')
  @HttpCode(200)
  async githubWebhook(
    @Headers('x-hub-signature-256') signature: string | undefined,
    @Headers('x-github-event') event: string | undefined,
    @Req() req: RawBodyRequest<Request>,
    @Body() body: GitHubPrPayload,
  ) {
    const secret = getEnv().GITHUB_WEBHOOK_SECRET;
    if (secret) {
      if (!signature || !req.rawBody) {
        return { error: 'Missing signature' };
      }
      const expected = 'sha256=' + createHmac('sha256', secret).update(req.rawBody).digest('hex');
      const sigBuf = Buffer.from(signature);
      const expBuf = Buffer.from(expected);
      if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
        return { error: 'Invalid signature' };
      }
    }

    if (event !== 'pull_request') {
      return { skipped: true, reason: `event=${event}` };
    }

    return this.prService.handleGitHubWebhook(body);
  }
}
