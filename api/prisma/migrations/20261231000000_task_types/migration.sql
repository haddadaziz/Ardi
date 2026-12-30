-- Apart from the next migration: PostgreSQL only accepts a new value once it is committed.

-- AlterEnum
ALTER TYPE "task_type" ADD VALUE 'FEEDING';
ALTER TYPE "task_type" ADD VALUE 'CLEANING';
ALTER TYPE "task_type" ADD VALUE 'OTHER';

-- AlterEnum
ALTER TYPE "stock_reason" ADD VALUE 'RETURN';
