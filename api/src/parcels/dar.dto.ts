import { ApiProperty } from '@nestjs/swagger';
import type { Task } from '../generated/prisma/client.js';
import { toDay } from './season.js';

/** A treatment whose pre-harvest interval (DAR) forbids a harvest. */
export class DarDto {
  @ApiProperty({ format: 'uuid', description: 'Intervention du traitement' })
  taskId: string;

  @ApiProperty({ example: 'Contre le mildiou' })
  title: string;

  @ApiProperty({ format: 'date', example: '2026-12-20' })
  treatedOn: string;

  @ApiProperty({
    format: 'date',
    example: '2026-12-27',
    description: 'Premier jour où la récolte est de nouveau possible',
  })
  endDate: string;

  static from(
    task?: Pick<Task, 'id' | 'title' | 'completedAt' | 'darEndDate'>,
  ): DarDto | null {
    if (!task?.completedAt || !task.darEndDate) return null;
    return {
      taskId: task.id,
      title: task.title,
      treatedOn: toDay(task.completedAt),
      endDate: toDay(task.darEndDate),
    };
  }
}
