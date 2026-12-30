import { Injectable, NotFoundException } from '@nestjs/common';
import { invalidField } from '../common/errors/refusals.js';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { IssueWithAuthor, SaveIssueDto } from './issue.dto.js';
import { findParcel, lockParcel } from './parcels.service.js';

/** The diseases and the pests seen on a parcel. */
@Injectable()
export class IssuesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(farmId: string, parcelId: string): Promise<IssueWithAuthor[]> {
    await findParcel(this.prisma, farmId, parcelId);
    return readIssues(this.prisma, parcelId);
  }

  add(
    reportedById: string,
    farmId: string,
    parcelId: string,
    dto: SaveIssueDto,
  ): Promise<IssueWithAuthor[]> {
    return this.change(farmId, parcelId, async (tx) => {
      await tx.cropIssue.create({
        data: { ...toRow(dto), parcelId, reportedById },
      });
    });
  }

  update(
    farmId: string,
    parcelId: string,
    id: string,
    dto: SaveIssueDto,
  ): Promise<IssueWithAuthor[]> {
    return this.change(farmId, parcelId, async (tx) => {
      const { count } = await tx.cropIssue.updateMany({
        where: { id, parcelId },
        data: toRow(dto),
      });
      if (count === 0) throw issueNotFound();
    });
  }

  remove(
    farmId: string,
    parcelId: string,
    id: string,
  ): Promise<IssueWithAuthor[]> {
    return this.change(farmId, parcelId, async (tx) => {
      const { count } = await tx.cropIssue.deleteMany({
        where: { id, parcelId },
      });
      if (count === 0) throw issueNotFound();
    });
  }

  private change(
    farmId: string,
    parcelId: string,
    write: (tx: Prisma.TransactionClient) => Promise<void>,
  ): Promise<IssueWithAuthor[]> {
    return this.prisma.$transaction(async (tx) => {
      await lockParcel(tx, farmId, parcelId);
      await write(tx);
      return readIssues(tx, parcelId);
    });
  }
}

/** Those that last, then the others, the latest first. */
const readIssues = (
  client: Prisma.TransactionClient,
  parcelId: string,
): Promise<IssueWithAuthor[]> =>
  client.cropIssue.findMany({
    where: { parcelId },
    include: { reportedBy: { select: { fullName: true } } },
    orderBy: [
      { resolvedOn: { sort: 'desc', nulls: 'first' } },
      { observedOn: 'desc' },
      { id: 'asc' },
    ],
  });

function toRow(dto: SaveIssueDto) {
  const { kind, name, severity, observedOn, resolvedOn, notes } = dto;
  if (resolvedOn && resolvedOn < observedOn) {
    throw invalidField(
      'resolvedOn',
      'isAfterObservation',
      'resolvedOn must follow observedOn',
    );
  }
  return {
    kind,
    name,
    severity,
    observedOn: new Date(observedOn),
    resolvedOn: resolvedOn ? new Date(resolvedOn) : null,
    notes: notes ?? null,
  };
}

const issueNotFound = () =>
  new NotFoundException({
    code: 'ISSUE_NOT_FOUND',
    message: 'This issue does not exist',
  });
