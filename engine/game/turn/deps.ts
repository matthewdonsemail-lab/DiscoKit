// What a turn needs from the rest of the game.
import type { GameContext } from '../context.ts';
import type { CharacterApi } from '../character.ts';
import type { CabinetApi } from '../cabinet.ts';
import type { MeaningApi } from '../meaning.ts';

export interface TurnDeps {
  ctx: GameContext;
  me: CharacterApi;
  cabinet: CabinetApi;
  meaning: MeaningApi;
}
