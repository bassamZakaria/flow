import { Transform } from 'class-transformer';
import { IsOptional, Matches } from 'class-validator';
import { GITHUB_LOGIN_REGEX } from '@/apps/users/dtos/update-user.dto';

/** Set or clear the GitHub login on a workspace member. Empty/null clears. */
export class SetMemberGithubLoginDto {
  @Transform(({ value }) => {
    if (value == null) return value;
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
  })
  @IsOptional()
  @Matches(GITHUB_LOGIN_REGEX, {
    message: 'githubLogin must be a valid GitHub username',
  })
  githubLogin!: string | null;
}
