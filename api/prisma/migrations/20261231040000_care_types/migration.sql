-- Apart from the next migration: PostgreSQL only accepts a new value once it is committed.

-- AlterEnum
ALTER TYPE "task_type" ADD VALUE 'VACCINATION';
ALTER TYPE "task_type" ADD VALUE 'VET_TREATMENT';
ALTER TYPE "task_type" ADD VALUE 'VET_VISIT';
