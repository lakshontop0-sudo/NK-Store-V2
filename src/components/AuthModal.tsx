import { useState } from 'react';
import { X } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { GameModeSelect } from './GameModeSelect.tsx';
import type { GameMode } from '../types/store.ts';
export function AuthModal(){
  const {authModalOpen,closeAuthModal,loginWithEmail,registerWithEmail}=useStore();
  const [register,setRegister]=useState(false),[name,setName]=useState(''),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[gameMode,setGameMode]=useState<GameMode|''>('');
  if(!authModalOpen)return null;
  const field='h-11 w-full border border-white/15 bg-[#0e0f13] px-3 text-sm text-[#f5f3ee] focus:border-[#d9a94e]';
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Store account">
  <form className="relative max-h-[90dvh] overflow-y-auto w-full max-w-md space-y-4 border border-[#d9a94e]/30 bg-[#111218] p-6" onSubmit={async e=>{e.preventDefault();if(!gameMode){setError('Choose a game mode.');return;}setBusy(true);setError('');try{if(register)await registerWithEmail(name,email,password,gameMode);else await loginWithEmail(email,password,gameMode);setPassword('');setGameMode('');}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}>
  <button type="button" onClick={()=>{setPassword('');setGameMode('');setError('');closeAuthModal()}} aria-label="Close sign-in" className="absolute right-4 top-4"><X className="h-5 w-5"/></button>
  <h2 className="font-[var(--font-display)] text-xl font-bold">{register?'Create Store Account':'Sign In to NK STORE'}</h2>
  <p className="text-xs text-[#9e9a92]">Use a separate store password, never your Minecraft password. Email recovery is not yet configured.</p>
  {register&&<label className="block text-sm">Display name<input className={field} value={name} onChange={e=>setName(e.target.value)} required maxLength={80}/></label>}
  <label className="block text-sm">Email<input className={field} type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required maxLength={254}/></label>
  <label className="block text-sm">Password<input className={field} type="password" autoComplete={register?'new-password':'current-password'} value={password} onChange={e=>setPassword(e.target.value)} required minLength={register?12:1} maxLength={128}/></label>
  <GameModeSelect value={gameMode} onChange={setGameMode} label="Preferred game mode" disabled={busy}/>
  {error&&<p role="alert" className="text-sm text-rose-400">{error}</p>}
  <button disabled={busy} className="h-11 w-full bg-[#d9a94e] font-semibold text-[#08080a] disabled:opacity-50">{busy?'Please wait…':register?'Register':'Sign In'}</button>
  <button type="button" onClick={()=>{setRegister(!register);setError('');}} className="text-xs text-[#ecc472]">{register?'Already registered? Sign in':'Create account'}</button>
  </form></div>;
}
