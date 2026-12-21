// The game, with the Thought Cabinet open over it.
import Game from '~/components/game/Game';
import '../game.css';
import './cabinet.css';

export default function CabinetPage() {
  return <Game initialPanel='cabinet' />;
}
