import { z } from 'zod';

// Achievement criteria are data, not code: a metric plus comparators, so a new
// achievement is just a DB row with this shape.
export const ACHIEVEMENT_METRICS = [
  // cumulative player_stats (freshly updated this game)
  'games_played',
  'wins',
  'total_points',
  'words_guessed_correct',
  'fastest_guess_ms',
  'avg_placement',
  // this game's result
  'game_score',
  'game_placement',
  'game_words_guessed',
  'game_words_drawn',
  'game_fastest_guess_ms',
] as const;

export const CriteriaSchema = z
  .object({
    metric: z.enum(ACHIEVEMENT_METRICS),
    gte: z.number().optional(),
    lte: z.number().optional(),
    eq: z.number().optional(),
  })
  .refine((c) => c.gte !== undefined || c.lte !== undefined || c.eq !== undefined, {
    message: 'criteria needs at least one comparator',
  });
export type Criteria = z.infer<typeof CriteriaSchema>;

export interface AchievementContext {
  stats: {
    gamesPlayed: number;
    wins: number;
    totalPoints: number;
    wordsGuessedCorrect: number;
    fastestGuessMs: number | null;
    avgPlacement: number | null;
  };
  game: {
    score: number;
    placement: number;
    wordsGuessed: number;
    wordsDrawn: number;
    fastestGuessMs: number | null;
  };
}

function metricValue(ctx: AchievementContext, metric: Criteria['metric']): number | null {
  switch (metric) {
    case 'games_played': return ctx.stats.gamesPlayed;
    case 'wins': return ctx.stats.wins;
    case 'total_points': return ctx.stats.totalPoints;
    case 'words_guessed_correct': return ctx.stats.wordsGuessedCorrect;
    case 'fastest_guess_ms': return ctx.stats.fastestGuessMs;
    case 'avg_placement': return ctx.stats.avgPlacement;
    case 'game_score': return ctx.game.score;
    case 'game_placement': return ctx.game.placement;
    case 'game_words_guessed': return ctx.game.wordsGuessed;
    case 'game_words_drawn': return ctx.game.wordsDrawn;
    case 'game_fastest_guess_ms': return ctx.game.fastestGuessMs;
  }
}

export function evaluate(criteria: unknown, ctx: AchievementContext): boolean {
  const parsed = CriteriaSchema.safeParse(criteria);
  if (!parsed.success) return false;
  const { metric, gte, lte, eq } = parsed.data;
  const value = metricValue(ctx, metric);
  if (value === null) return false; // an unset metric can't satisfy a threshold
  if (gte !== undefined && !(value >= gte)) return false;
  if (lte !== undefined && !(value <= lte)) return false;
  if (eq !== undefined && value !== eq) return false;
  return true;
}

export interface AchievementSeed {
  key: string;
  name: string;
  description: string;
  criteria: Criteria;
}

export const ACHIEVEMENT_SEED: AchievementSeed[] = [
  { key: 'first_game', name: 'First Steps', description: 'Play your first game.', criteria: { metric: 'games_played', gte: 1 } },
  { key: 'first_win', name: 'Winner', description: 'Win a game.', criteria: { metric: 'wins', gte: 1 } },
  { key: 'ten_wins', name: 'Champion', description: 'Win 10 games.', criteria: { metric: 'wins', gte: 10 } },
  { key: 'points_1000', name: 'Point Collector', description: 'Earn 1,000 total points.', criteria: { metric: 'total_points', gte: 1000 } },
  { key: 'guess_50', name: 'Sharp Eye', description: 'Correctly guess 50 words.', criteria: { metric: 'words_guessed_correct', gte: 50 } },
  { key: 'speed_demon', name: 'Speed Demon', description: 'Guess a word within 5 seconds.', criteria: { metric: 'game_fastest_guess_ms', lte: 5000 } },
  { key: 'high_scorer', name: 'High Scorer', description: 'Score 300+ in a single game.', criteria: { metric: 'game_score', gte: 300 } },
];
