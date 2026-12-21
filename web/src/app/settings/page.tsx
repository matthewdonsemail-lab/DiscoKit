// The game, with your settings open over it.
import Game from '~/components/game/Game';
import '../game.css';
import '../cabinet/cabinet.css';

export default function SettingsPage() {
  return <Game initialPanel='settings' />;
}
