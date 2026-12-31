-- Apart from the next migration: PostgreSQL only accepts a new value once it is committed.

-- AlterEnum
ALTER TYPE "stock_reason" ADD VALUE 'HARVEST';
ALTER TYPE "stock_reason" ADD VALUE 'MANURE';
