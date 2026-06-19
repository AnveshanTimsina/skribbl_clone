import { Prisma } from '@prisma/client';
import { evaluate } from '../game/achievements.js';
import { prisma } from './prisma.js';

export interface GameEndPlayer {
  id: string;
  name: string;
  isGuest: boolean;
  score: number;
  wordsDrawn: number;
  wordsGuessed: number;
  fastestGuessMs: number | null;
  // Current socket id (for targeting achievementUnlocked); not persisted.
  socketId: string | null;
}

export interface UnlockedAchievement {
  userId: string;
  key: string;
  name: string;
}

export interface GameEndSnapshot {
  roomCode: string;
  settings: unknown;
  numRounds: number;
  startedAt: number | null;
  players: GameEndPlayer[];
}

// Pure SQL increments (not JS read-modify-write) so concurrent game-ends can't
// lose updates. avg_placement uses the old games_played, then it's incremented.
export async function incrementPlayerStats(
  tx: Prisma.TransactionClient,
  userId: string,
  s: { score: number; win: number; wordsGuessed: number; fastest: number | null; placement: number },
): Promise<void> {
  await tx.$executeRaw`
    INSERT INTO player_stats
      (user_id, games_played, wins, total_points, words_guessed_correct, fastest_guess_ms, avg_placement, updated_at)
    VALUES
      (${userId}, 1, ${s.win}, ${s.score}, ${s.wordsGuessed}, ${s.fastest}, ${s.placement}, now())
    ON CONFLICT (user_id) DO UPDATE SET
      avg_placement = (COALESCE(player_stats.avg_placement, 0) * player_stats.games_played + ${s.placement})
                      / (player_stats.games_played + 1),
      games_played = player_stats.games_played + 1,
      wins = player_stats.wins + ${s.win},
      total_points = player_stats.total_points + ${s.score},
      words_guessed_correct = player_stats.words_guessed_correct + ${s.wordsGuessed},
      fastest_guess_ms = CASE
        WHEN player_stats.fastest_guess_ms IS NULL THEN ${s.fastest}
        WHEN ${s.fastest}::int IS NULL THEN player_stats.fastest_guess_ms
        ELSE LEAST(player_stats.fastest_guess_ms, ${s.fastest}) END,
      updated_at = now()
  `;
}

// Persist a completed game in one transaction: the games row, a game_players row
// per participant (guests as user_id = NULL), and a stats increment per account.
export async function persistGameEnd(snapshot: GameEndSnapshot): Promise<UnlockedAchievement[]> {
  const ranked = [...snapshot.players].sort((a, b) => b.score - a.score);
  const placement = new Map<string, number>();
  ranked.forEach((p, i) => placement.set(p.id, i + 1));

  return prisma.$transaction(async (tx) => {
    const game = await tx.game.create({
      data: {
        roomCode: snapshot.roomCode,
        settings: snapshot.settings as Prisma.InputJsonValue,
        numRounds: snapshot.numRounds,
        status: 'completed',
        startedAt: snapshot.startedAt ? new Date(snapshot.startedAt) : null,
        endedAt: new Date(),
      },
    });

    const achievements = await tx.achievement.findMany();
    const unlocked: UnlockedAchievement[] = [];

    for (const p of snapshot.players) {
      const place = placement.get(p.id) ?? snapshot.players.length;
      await tx.gamePlayer.create({
        data: {
          gameId: game.id,
          userId: p.isGuest ? null : p.id, // guests are never linked to a user
          displayName: p.name,
          finalScore: p.score,
          placement: place,
          wordsDrawn: p.wordsDrawn,
          wordsGuessed: p.wordsGuessed,
        },
      });
      if (p.isGuest) continue;

      await incrementPlayerStats(tx, p.id, {
        score: p.score,
        win: place === 1 ? 1 : 0,
        wordsGuessed: p.wordsGuessed,
        fastest: p.fastestGuessMs,
        placement: place,
      });

      const stats = await tx.playerStats.findUnique({ where: { userId: p.id } });
      if (!stats) continue;
      const context = {
        stats: {
          gamesPlayed: stats.gamesPlayed,
          wins: stats.wins,
          totalPoints: stats.totalPoints,
          wordsGuessedCorrect: stats.wordsGuessedCorrect,
          fastestGuessMs: stats.fastestGuessMs,
          avgPlacement: stats.avgPlacement,
        },
        game: { score: p.score, placement: place, wordsGuessed: p.wordsGuessed, wordsDrawn: p.wordsDrawn, fastestGuessMs: p.fastestGuessMs },
      };
      const owned = new Set(
        (await tx.userAchievement.findMany({ where: { userId: p.id }, select: { achievementId: true } })).map(
          (x) => x.achievementId,
        ),
      );
      for (const a of achievements) {
        if (owned.has(a.id)) continue;
        if (evaluate(a.criteria, context)) {
          await tx.userAchievement.create({ data: { userId: p.id, achievementId: a.id } });
          unlocked.push({ userId: p.id, key: a.key, name: a.name });
        }
      }
    }
    return unlocked;
  });
}
