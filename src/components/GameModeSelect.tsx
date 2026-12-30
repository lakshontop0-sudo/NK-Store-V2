import { GAME_MODES, GAME_MODE_LABELS, type GameMode } from '../types/store.ts';

interface Props {
  value: GameMode | '';
  onChange: (value: GameMode | '') => void;
  label?: string;
  required?: boolean;
  disabled?: boolean;
}

export function GameModeSelect({ value, onChange, label = 'Game mode', required = true, disabled = false }: Props) {
  return <label className="block text-sm text-[#f5f3ee]">
    <span>{label}</span>
    <select className="mt-1 h-11 w-full border border-white/15 bg-[#0e0f13] px-3 text-sm text-[#f5f3ee] focus:border-[#d9a94e] focus:outline-none"
      required={required} disabled={disabled} value={value}
      onChange={e=>onChange(e.currentTarget.value as GameMode | '')}>
      <option value="">Choose a game mode</option>
      {GAME_MODES.map(mode=><option value={mode} key={mode}>{GAME_MODE_LABELS[mode]}</option>)}
    </select>
  </label>;
}
