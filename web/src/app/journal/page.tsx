// The game, with your journal open over it.
import Game from '~/components/game/Game';
import '../game.css';
import '../cabinet/cabinet.css';

export default function JournalPage() {
  return <Game initialPanel='journal' />;
}
