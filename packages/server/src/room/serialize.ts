import type { PublicGameState, PublicPlayer } from '@skribbl/shared';
import { maskWord } from '../game/guess.js';
import type { Room, ServerPlayer } from '../store/RoomStore.js';

export function toPublicPlayer(player: ServerPlayer, hostId: string): PublicPlayer {
  return {
    id: player.id,
    name: player.name,
    isHost: player.id === hostId,
    isGuest: player.isGuest,
    score: player.score,
    hasGuessed: player.hasGuessed,
    connected: player.connected,
  };
}

// Public state broadcast to the whole room. The word never appears here, only
// its masked form and length; the real word goes out privately or at TURN_END.
export function toPublicGameState(room: Room): PublicGameState {
  return {
    roomCode: room.code,
    phase: room.phase,
    hostId: room.hostId,
    settings: room.settings,
    players: [...room.players.values()].map((p) => toPublicPlayer(p, room.hostId)),
    round: room.round,
    totalRounds: room.settings.rounds,
    drawerId: room.drawerId,
    maskedWord: room.word ? maskWord(room.word, room.revealedHintIndices) : '',
    wordLength: room.word ? room.word.length : 0,
    endsAt: room.endsAt,
  };
}
