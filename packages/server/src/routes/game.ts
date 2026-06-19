import type { FastifyInstance } from 'fastify';
import { prisma } from '../db/prisma.js';
import { requireAuth } from '../auth/restAuth.js';
import type { RoomStore } from '../store/RoomStore.js';

const TOP_N = 20;

export async function registerGameRoutes(app: FastifyInstance, store: RoomStore): Promise<void> {
  app.get('/leaderboard', async (_request, reply) => {
    const top = await prisma.playerStats.findMany({
      orderBy: { totalPoints: 'desc' },
      take: TOP_N,
      include: { user: true },
    });
    return reply.send({
      type: 'alltime',
      entries: top.map((s, i) => ({ rank: i + 1, userId: s.userId, username: s.user.username, points: s.totalPoints })),
    });
  });

  // Points from games ended in the last 7 days.
  app.get('/leaderboard/weekly', async (_request, reply) => {
    const rows = await prisma.$queryRaw<{ user_id: string; username: string; points: number }[]>`
      SELECT gp.user_id, u.username, SUM(gp.final_score)::int AS points
      FROM game_players gp
      JOIN games g ON g.id = gp.game_id
      JOIN users u ON u.id = gp.user_id
      WHERE gp.user_id IS NOT NULL AND g.ended_at > now() - interval '7 days'
      GROUP BY gp.user_id, u.username
      ORDER BY points DESC
      LIMIT ${TOP_N}
    `;
    return reply.send({
      type: 'weekly',
      entries: rows.map((r, i) => ({ rank: i + 1, userId: r.user_id, username: r.username, points: Number(r.points) })),
    });
  });

  app.get('/me/achievements', { preHandler: requireAuth }, async (request, reply) => {
    const userId = request.authUser!.id;
    const [all, owned] = await Promise.all([
      prisma.achievement.findMany(),
      prisma.userAchievement.findMany({ where: { userId } }),
    ]);
    const unlockedAt = new Map(owned.map((o) => [o.achievementId, o.unlockedAt]));
    return reply.send(
      all.map((a) => ({
        key: a.key,
        name: a.name,
        description: a.description,
        unlockedAt: unlockedAt.has(a.id) ? unlockedAt.get(a.id)!.toISOString() : null,
      })),
    );
  });

  app.get('/public-rooms', async (_request, reply) => {
    const rooms = await store.listOpenPublicRooms();
    return reply.send({ rooms });
  });
}
