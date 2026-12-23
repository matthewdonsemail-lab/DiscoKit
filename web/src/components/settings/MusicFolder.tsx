'use client';

// Settings, under Music: which of the folders in data/music plays, or all of it.
import { useSyncExternalStore } from 'react';
import { musicState, pickFolder, songsIn, watchMusic } from '~/lib/music';
import { play } from '~/lib/audio';
import { Bone } from '~/components/game/Bone';
import { Pick } from './SettingsPanel';

const NONE = musicState();

export default function MusicFolder() {
  const { folder, folders, all, loaded, missing } = useSyncExternalStore(watchMusic, musicState, () => NONE);
  const n = folder ? songsIn(folder).length : all.length;
  return (
    <div className='row music-folder'>
      <span className='name'>
        Music folder
        <small>{!loaded && !missing ? <Bone w='14em' /> : folders.length ? `${n} ${n === 1 ? 'song' : 'songs'} playing${folder ? ` from data/music/${folder}` : ', from every folder'}` : 'Make folders in data/music and pick one here.'}</small>
      </span>
      {folders.length > 0 && <Pick value={folder} options={[['', 'All'], ...folders.map((f): [string, string] => [f, f.replaceAll('/', ' › ')])]} onPick={(f) => { pickFolder(f); play('hover'); }} />}
    </div>
  );
}
