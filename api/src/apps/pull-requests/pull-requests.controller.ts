import { AgentKeyAllowed } from '@/apps/auth/workspace-scope.guard';
import { Body, Controller, Delete, Get, Headers, HttpCode, Param, Post, Query, RawBodyRequest, Req, UnauthorizedException } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PullRequestsService, GitHubPrPayload } from './pull-requests.service';
import { AttachPullRequestDto, LookupPullRequestDto } from './dtos/pr.dto';
import { Public } from '@/apps/auth/jwt-auth.guard';
import { CurrentUser, AuthenticatedUser } from '@/apps/auth/current-user.decorator';
import { getEnv } from '@/environments';
import { NodeEnv } from '@/environments';
import { createHmac, timingSafeEqual } from 'crypto';
import { Request } from 'express';

@ApiTags('pull-requests')
@Controller()
export class PullRequestsController {
  // In-memory replay guard. Good enough for the current single-replica deployment;
  // a shared store (Redis/DB) is needed before scaling out.
  private readonly seenDeliveries = new Map<string, number>();

  constructor(private readonly prService: PullRequestsService) {}

  private rememberDelivery(id: string): boolean {
    const now = Date.now();
    for (const [k, t] of this.seenDeliveries) {
      if (now - t > 10 * 60_000) this.seenDeliveries.delete(k);
    }
    if (this.seenDeliveries.has(id)) return false;
    this.seenDeliveries.set(id, now);
    return true;
  }

  @AgentKeyAllowed()
  @Get('tasks/:taskUuid/pull-requests')
  list(@Param('taskUuid') taskUuid: string) {
    return this.prService.listForTask(taskUuid);
  }

  @AgentKeyAllowed()
  @Post('tasks/:taskUuid/pull-requests')
  add(@Param('taskUuid') taskUuid: string, @Body() body: AttachPullRequestDto) {
    return this.prService.addToTask(taskUuid, body.url);
  }

  @Get('pull-requests/lookup')
  lookup(
    @Query() dto: LookupPullRequestDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.prService.lookupTasksForPr(dto.repo, dto.number, user?.workspaceId);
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
    @Headers('x-github-delivery') deliveryId: string | undefined,
    @Req() req: RawBodyRequest<Request>,
    @Body() body: GitHubPrPayload,
  ) {
    const env = getEnv();
    const secret = env.GITHUB_WEBHOOK_SECRET;
    // Always require the signature unless the explicit dev escape hatch is on
    // AND we're not in production. Production env validation also rejects an
    // empty GITHUB_WEBHOOK_SECRET, but the controller enforces it independently
    // so a misconfigured server can't silently accept unsigned payloads.
    const allowUnsigned = env.WEBHOOKS_ALLOW_UNSIGNED && env.NODE_ENV !== NodeEnv.Production;
    if (!secret) {
      if (!allowUnsigned) throw new UnauthorizedException('Webhook secret not configured');
    } else {
      if (!signature || !req.rawBody) {
        throw new UnauthorizedException('Missing signature');
      }
      const expected = 'sha256=' + createHmac('sha256', secret).update(req.rawBody).digest('hex');
      const sigBuf = Buffer.from(signature);
      const expBuf = Buffer.from(expected);
      if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
        throw new UnauthorizedException('Invalid signature');
      }
    }

    if (deliveryId && !this.rememberDelivery(deliveryId)) {
      return { skipped: true, reason: 'duplicate delivery' };
    }

    if (event !== 'pull_request') {
      return { skipped: true, reason: `event=${event}` };
    }

    try {
      return await this.prService.handleGitHubWebhook(body);
    } catch (err) {
      // Forget the delivery id on failure so a GitHub redelivery (same GUID)
      // is processed instead of being skipped as a duplicate.
      if (deliveryId) this.seenDeliveries.delete(deliveryId);
      throw err;
    }
  }
}
