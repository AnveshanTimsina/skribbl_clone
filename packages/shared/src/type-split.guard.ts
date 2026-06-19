import type { DrawerPrivateState, PublicGameState } from './schemas.js';

declare const publicState: PublicGameState;
declare const drawerState: DrawerPrivateState;

// @ts-expect-error DrawerPrivateState is not assignable to PublicGameState
const asPublic: PublicGameState = drawerState;

// @ts-expect-error PublicGameState is not assignable to DrawerPrivateState
const asDrawer: DrawerPrivateState = publicState;

void asPublic;
void asDrawer;

export {};
