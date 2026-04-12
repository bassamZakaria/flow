import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Board } from '@/data-service/entities/board/board.entity';
import { BoardColumn } from '@/data-service/entities/board/board-column.entity';
import { Task } from '@/data-service/entities/task/task.entity';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { ProjectsService } from '../projects/projects.service';
import { CreateBoardDto } from './dtos/create-board.dto';
import { UpdateBoardDto } from './dtos/update-board.dto';
import { CreateColumnDto, ReorderColumnsDto, UpdateColumnDto } from './dtos/column.dto';

@Injectable()
export class BoardsService {
  constructor(
    @InjectRepository(Board) private readonly boardRepo: Repository<Board>,
    @InjectRepository(BoardColumn) private readonly columnRepo: Repository<BoardColumn>,
    @InjectRepository(Task) private readonly taskRepo: Repository<Task>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly projectsService: ProjectsService,
  ) {}

  async create(dto: CreateBoardDto): Promise<Board> {
    const project = await this.projectsService.findByUuid(dto.projectUuid);
    return this.dataSource.transaction(async (manager) => {
      if (dto.isDefault) {
        await manager.update(Board, { projectId: project.id }, { isDefault: false });
      }
      const board = manager.create(Board, {
        projectId: project.id,
        name: dto.name,
        isDefault: dto.isDefault ?? false,
      });
      return manager.save(Board, board);
    });
  }

  async listForProject(projectUuid: string): Promise<Board[]> {
    const project = await this.projectsService.findByUuid(projectUuid);
    return this.boardRepo.find({
      where: { projectId: project.id },
      order: { isDefault: 'DESC', createdAt: 'ASC' },
    });
  }

  async findByUuid(uuid: string): Promise<Board & { columns: BoardColumn[] }> {
    const board = await this.boardRepo.findOne({ where: { uuid } });
    if (!board) ExceptionUtility.notFound('Board', uuid);
    const columns = await this.columnRepo.find({
      where: { boardId: board!.id },
      order: { position: 'ASC' },
    });
    return Object.assign(board!, { columns });
  }

  async update(uuid: string, dto: UpdateBoardDto): Promise<Board> {
    const board = await this.boardRepo.findOne({ where: { uuid } });
    if (!board) ExceptionUtility.notFound('Board', uuid);
    return this.dataSource.transaction(async (manager) => {
      if (dto.isDefault) {
        await manager.update(Board, { projectId: board!.projectId }, { isDefault: false });
      }
      Object.assign(board!, dto);
      return manager.save(Board, board!);
    });
  }

  async remove(uuid: string): Promise<void> {
    const board = await this.boardRepo.findOne({ where: { uuid } });
    if (!board) ExceptionUtility.notFound('Board', uuid);
    const count = await this.boardRepo.count({ where: { projectId: board!.projectId } });
    if (count <= 1) ExceptionUtility.forbidden('Cannot delete the only board in a project');
    await this.boardRepo.softRemove(board!);
  }

  // ---------- Columns ----------
  async addColumn(boardUuid: string, dto: CreateColumnDto): Promise<BoardColumn> {
    const board = await this.boardRepo.findOne({ where: { uuid: boardUuid } });
    if (!board) ExceptionUtility.notFound('Board', boardUuid);

    let position = dto.position;
    if (position === undefined) {
      const max = await this.columnRepo
        .createQueryBuilder('c')
        .select('MAX(c.position)', 'max')
        .where('c.board_id = :id', { id: board!.id })
        .getRawOne<{ max: number | null }>();
      position = (max?.max ?? -1) + 1;
    }

    return this.columnRepo.save(
      this.columnRepo.create({
        boardId: board!.id,
        name: dto.name,
        color: dto.color ?? '#94A3B8',
        position,
        wipLimit: dto.wipLimit ?? null,
      }),
    );
  }

  async updateColumn(boardUuid: string, columnUuid: string, dto: UpdateColumnDto): Promise<BoardColumn> {
    const column = await this.columnRepo.findOne({
      where: { uuid: columnUuid },
      relations: { board: true },
    });
    if (!column || column.board.uuid !== boardUuid) ExceptionUtility.notFound('Column', columnUuid);
    Object.assign(column!, dto);
    return this.columnRepo.save(column!);
  }

  async reorderColumns(boardUuid: string, dto: ReorderColumnsDto): Promise<BoardColumn[]> {
    const board = await this.boardRepo.findOne({ where: { uuid: boardUuid } });
    if (!board) ExceptionUtility.notFound('Board', boardUuid);
    return this.dataSource.transaction(async (manager) => {
      for (let i = 0; i < dto.ids.length; i++) {
        await manager.update(BoardColumn, { uuid: dto.ids[i], boardId: board!.id }, { position: i });
      }
      return manager.find(BoardColumn, { where: { boardId: board!.id }, order: { position: 'ASC' } });
    });
  }

  async removeColumn(boardUuid: string, columnUuid: string): Promise<void> {
    const column = await this.columnRepo.findOne({
      where: { uuid: columnUuid },
      relations: { board: true },
    });
    if (!column || column.board.uuid !== boardUuid) ExceptionUtility.notFound('Column', columnUuid);

    // Move tasks to the first remaining column in this board.
    const remaining = await this.columnRepo.find({
      where: { boardId: column!.boardId },
      order: { position: 'ASC' },
    });
    const fallback = remaining.find((c) => c.id !== column!.id);
    if (!fallback) ExceptionUtility.forbidden('Cannot delete the only column on a board');

    await this.dataSource.transaction(async (manager) => {
      await manager.update(Task, { boardColumnId: column!.id }, { boardColumnId: fallback!.id });
      await manager.remove(BoardColumn, column!);
    });
  }
}
