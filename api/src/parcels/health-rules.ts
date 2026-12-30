import type { CropIssue } from '../generated/prisma/client.js';

export const HEALTH_LEVELS = ['GOOD', 'WATCH', 'POOR'] as const;
export type HealthLevel = (typeof HEALTH_LEVELS)[number];

/** The state of a parcel follows from its gravest issue. The gravest comes first. */
export function summarizeHealth(
  lasting: Pick<CropIssue, 'name' | 'severity'>[],
): { level: HealthLevel; issues: string[] } {
  const isSevere = lasting.some(({ severity }) => severity === 'HIGH');
  return {
    level: isSevere ? 'POOR' : lasting.length > 0 ? 'WATCH' : 'GOOD',
    issues: lasting.map(({ name }) => name),
  };
}
