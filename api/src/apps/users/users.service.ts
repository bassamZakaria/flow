import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import { User } from '@/data-service/entities/user/user.entity';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { CreateUserDto } from './dtos/create-user.dto';
import { UpdateUserDto } from './dtos/update-user.dto';
import { ListUsersDto } from './dtos/list-users.dto';

@Injectable()
export class UsersService {
  constructor(@InjectRepository(User) private readonly userRepo: Repository<User>) {}

  async create(dto: CreateUserDto): Promise<User> {
    const exists = await this.userRepo.findOne({ where: { email: dto.email } });
    if (exists) ExceptionUtility.conflict(`User with email ${dto.email} already exists`);

    const user = this.userRepo.create({
      email: dto.email,
      firstName: dto.firstName,
      lastName: dto.lastName,
      avatarUrl: dto.avatarUrl ?? null,
      isActive: dto.isActive ?? true,
    });
    return this.userRepo.save(user);
  }

  async findAll(dto: ListUsersDto): Promise<{ items: User[]; meta: { page: number; pageSize: number; total: number } }> {
    const qb = this.userRepo.createQueryBuilder('u');
    if (dto.q) {
      qb.andWhere(
        new Brackets((b) => {
          b.where('u.email LIKE :q', { q: `%${dto.q}%` })
            .orWhere('u.first_name LIKE :q', { q: `%${dto.q}%` })
            .orWhere('u.last_name LIKE :q', { q: `%${dto.q}%` });
        }),
      );
    }
    if (dto.isActive !== undefined) {
      qb.andWhere('u.is_active = :isActive', { isActive: dto.isActive });
    }
    qb.orderBy('u.createdAt', 'DESC').skip(dto.skip).take(dto.take);
    const [items, total] = await qb.getManyAndCount();
    return { items, meta: { page: dto.page, pageSize: dto.pageSize, total } };
  }

  async findByUuid(uuid: string): Promise<User> {
    const user = await this.userRepo.findOne({ where: { uuid } });
    if (!user) ExceptionUtility.notFound('User', uuid);
    return user!;
  }

  /** Exact, case-insensitive email lookup. Returns null when no row matches. */
  async findByEmail(email: string): Promise<User | null> {
    return this.userRepo
      .createQueryBuilder('u')
      .where('LOWER(u.email) = :email', { email: email.toLowerCase() })
      .getOne();
  }

  /** Case-insensitive GitHub login lookup. Returns null when no member has claimed it. */
  async findByGithubLogin(login: string): Promise<User | null> {
    if (!login) return null;
    return this.userRepo
      .createQueryBuilder('u')
      .where('LOWER(u.github_login) = :login', { login: login.toLowerCase() })
      .getOne();
  }

  async findByUuids(uuids: string[]): Promise<User[]> {
    if (uuids.length === 0) return [];
    return this.userRepo.createQueryBuilder('u').whereInIds([]).orWhere('u.uuid IN (:...uuids)', { uuids }).getMany();
  }

  async update(uuid: string, dto: UpdateUserDto): Promise<User> {
    const user = await this.findByUuid(uuid);
    if (Object.prototype.hasOwnProperty.call(dto, 'githubLogin')) {
      await this.applyGithubLogin(user, dto.githubLogin ?? null);
    }
    const { githubLogin: _gh, ...rest } = dto;
    Object.assign(user, rest);
    return this.userRepo.save(user);
  }

  /**
   * Set or clear `user.githubLogin`. Stored lowercased so the partial unique
   * index on `LOWER(github_login)` is reliable. Throws conflict if another
   * member already claimed the same login.
   */
  async applyGithubLogin(user: User, raw: string | null): Promise<void> {
    if (raw == null || raw === '') {
      user.githubLogin = null;
      return;
    }
    const normalized = raw.trim().toLowerCase();
    const owner = await this.findByGithubLogin(normalized);
    if (owner && owner.id !== user.id) {
      ExceptionUtility.conflict(
        `GitHub login '${normalized}' is already linked to another member`,
      );
    }
    user.githubLogin = normalized;
  }

  async claimInvitedStub(
    uuid: string,
    payload: { firstName: string; lastName: string; avatarUrl?: string | null },
  ): Promise<User> {
    const user = await this.findByUuid(uuid);
    if (user.invitedAt == null) return user;
    user.invitedAt = null;
    if (payload.firstName) user.firstName = payload.firstName;
    if (payload.lastName) user.lastName = payload.lastName;
    if (payload.avatarUrl !== undefined) user.avatarUrl = payload.avatarUrl ?? null;
    return this.userRepo.save(user);
  }

  async remove(uuid: string): Promise<void> {
    const user = await this.findByUuid(uuid);
    await this.userRepo.softRemove(user);
  }
}
