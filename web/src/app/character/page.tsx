// The game, with your character open over it.
import Game from '~/components/game/Game';
import '../game.css';
import '../cabinet/cabinet.css';

export default function CharacterPage() {
  return <Game initialPanel='character' />;
}
