import { randomInt } from 'node:crypto';
import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '@skribbl/shared';
import type { RoomStore } from '../store/RoomStore.js';

function randomCode(): string {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)];
  }
  return code;
}

export async function generateRoomCode(store: RoomStore): Promise<string> {
  // Collisions are vanishingly rare in this keyspace; the loop is a guard.
  for (let attempt = 0; attempt < 100; attempt++) {
    const code = randomCode();
    const existing = await store.get(code);
    if (!existing) return code;
  }
  throw new Error('failed to generate a unique room code');
}
