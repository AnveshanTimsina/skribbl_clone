import type { Prisma } from '@prisma/client';
import { ACHIEVEMENT_SEED } from '../game/achievements.js';
import { prisma } from './prisma.js';

// Idempotently upsert the seed achievements by key.
export async function seedAchievements(): Promise<void> {
  for (const a of ACHIEVEMENT_SEED) {
    await prisma.achievement.upsert({
      where: { key: a.key },
      create: { key: a.key, name: a.name, description: a.description, criteria: a.criteria as Prisma.InputJsonValue },
      update: { name: a.name, description: a.description, criteria: a.criteria as Prisma.InputJsonValue },
    });
  }
}
