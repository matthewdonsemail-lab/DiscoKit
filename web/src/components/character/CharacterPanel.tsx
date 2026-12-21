'use client';

// Your character, over the game: the skill editor's skill cards and side panel (the
// skill-editor submodule, unchanged), with your levels in them. Its own styles are scoped
// to this panel (.editor) as they load, so the game screen keeps its look. Under them, how
// much each skill gets to speak.
import SkillContainer from '@/components/SkillsContainer';
import SidePanel from '@/components/SidePanel';
import '../../../../skill-editor/src/styles/globals.css';
import '../../../../skill-editor/src/styles/animations.css';
import CharacterSync from './CharacterSync';
import WhoSpeaks from './WhoSpeaks';

export default function CharacterPanel({ onClose, leaving = false }: { onClose: () => void; leaving?: boolean }) {
  return (
    <div className={`panel-screen editor md:text-xl${leaving ? ' leaving' : ''}`}>
      <button className='panel-x' onClick={onClose} title='Close (Esc)' aria-label='Close'>
        ✕
      </button>
      <CharacterSync />
      <ul className='flex flex-col 2xl:flex-row justify-center items-center'>
        <li id='skill-container' className='w-full 2xl:px-12 py-8 2xl:w-2/3'>
          <SkillContainer />
        </li>
        <li id='side-panel-container' className='w-full 2xl:px-24 py-8 2xl:w-1/3'>
          <SidePanel />
        </li>
      </ul>
      <WhoSpeaks />
    </div>
  );
}
