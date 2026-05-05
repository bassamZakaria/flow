import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { WorkspaceMember } from '@/data-service/entities/workspace/workspace-member.entity';
import { ExceptionUtility } from '@/common/utilities/exception.utility';

@Injectable()
export class WorkspaceMemberGuard {
  constructor(
    @InjectRepository(WorkspaceMember) private readonly members: Repository<WorkspaceMember>,
  ) {}

  /**
   * Verifies that every uuid in `userUuids` is a member of `workspaceId`.
   * Returns the numeric user ids in input order on success.
   * Throws `forbidden` if any uuid is missing from the workspace's membership.
   */
  async assertAllMembers(userUuids: string[], workspaceId: number): Promise<string[]> {
    if (userUuids.length === 0) return [];
    const rows = await this.members
      .createQueryBuilder('wm')
      .innerJoin('wm.user', 'u')
      .select(['wm.userId AS "userId"', 'u.uuid AS "uuid"'])
      .where('wm.workspaceId = :wid', { wid: workspaceId })
      .andWhere('u.uuid IN (:...uuids)', { uuids: userUuids })
      .getRawMany<{ userId: number; uuid: string }>();
    const found = new Map(rows.map((r) => [r.uuid, String(r.userId)]));
    const missing = userUuids.filter((u) => !found.has(u));
    if (missing.length) {
      ExceptionUtility.forbidden(
        `User(s) are not members of this workspace: ${missing.join(', ')}`,
      );
    }
    return userUuids.map((u) => found.get(u)!);
  }
}
