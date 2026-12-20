import { useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';

type Mode = 'login' | 'register' | 'reset';

export function AuthModal() {
  const { authModalOpen, closeAuthModal, loginWithGoogle, loginWithEmail, registerWithEmail, requestPasswordReset } =
    useStore();

  const [mode, setMode] = useState<Mode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  if (!authModalOpen) return null;

  const formatAuthError = (err: unknown): string => {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('operation-not-allowed')) {
      return 'Email/Password sign-in is not yet enabled in Firebase Console. Use Google Sign-In right now, or enable Email/Password under Authentication → Sign-in method.';
    }
    if (msg.includes('popup-closed-by-user')) return 'Sign-in popup was closed before completing.';
    if (msg.includes('invalid-credential') || msg.includes('wrong-password')) return 'Invalid email or password.';
    if (msg.includes('email-already-in-use')) return 'An account already exists with this email address.';
    if (msg.includes('weak-password')) return 'Password must be at least 6 characters long.';
    return msg.replace(/^Firebase:\s*/i, '');
  };

  const handleGoogle = async () => {
    setError('');
    setInfo('');
    setSubmitting(true);
    try {
      await loginWithGoogle();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await loginWithEmail(email, password);
      } else if (mode === 'register') {
        await registerWithEmail(name, email, password);
      } else {
        await requestPasswordReset(email);
        setInfo('Password reset link sent to your email address.');
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="relative w-full max-w-md border border-[#d9a94e]/30 bg-[#111218] p-6 sm:p-8 animate-nk-fade-up">
        <button
          type="button"
          onClick={closeAuthModal}
          aria-label="Close sign in dialog"
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center text-[#b4b0a7] hover:text-[#f5f3ee]"
        >
          <X className="h-5 w-5" />
        </button>

        <h2 id="auth-modal-title" className="font-[var(--font-display)] text-xl font-bold text-[#f5f3ee]">
          {mode === 'login' ? 'Sign In to NK STORE' : mode === 'register' ? 'Create Store Account' : 'Reset Store Password'}
        </h2>
        <p className="mt-1.5 text-xs text-[#9e9a92]">
          Separate store account only. Never enter your Minecraft server password.
        </p>

        <button
          type="button"
          disabled={submitting}
          onClick={handleGoogle}
          className="mt-6 flex h-11 w-full items-center justify-center gap-2.5 border border-[#d9a94e]/40 bg-[#181922] text-sm font-medium text-[#f5f3ee] hover:border-[#d9a94e] hover:bg-[#1f212c] transition-colors disabled:opacity-60"
        >
          <ShieldCheck className="h-4 w-4 text-[#d9a94e]" />
          Continue with Google
        </button>

        <div className="my-5 flex items-center gap-3 text-[11px] uppercase tracking-wider text-[#7e7a72]">
          <span className="h-px flex-1 bg-white/10" />
          <span>or with email</span>
          <span className="h-px flex-1 bg-white/10" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'register' && (
            <div>
              <label className="block text-xs font-medium text-[#b4b0a7] mb-1">Display Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your store name"
                className="h-11 w-full border border-white/15 bg-[#0e0f13] px-3.5 text-sm text-[#f5f3ee] focus:border-[#d9a94e] focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#b4b0a7] mb-1">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="h-11 w-full border border-white/15 bg-[#0e0f13] px-3.5 text-sm text-[#f5f3ee] focus:border-[#d9a94e] focus:outline-none"
            />
          </div>

          {mode !== 'reset' && (
            <div>
              <label className="block text-xs font-medium text-[#b4b0a7] mb-1">Store Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="h-11 w-full border border-white/15 bg-[#0e0f13] px-3.5 text-sm text-[#f5f3ee] focus:border-[#d9a94e] focus:outline-none"
              />
            </div>
          )}

          {error && <p className="text-xs text-rose-400 leading-relaxed">{error}</p>}
          {info && <p className="text-xs text-emerald-400 leading-relaxed">{info}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="h-11 w-full bg-[#d9a94e] text-sm font-semibold text-[#08080a] hover:bg-[#ecc472] transition-colors disabled:opacity-60"
          >
            {submitting
              ? 'Please wait...'
              : mode === 'login'
              ? 'Sign In'
              : mode === 'register'
              ? 'Create Account'
              : 'Send Reset Link'}
          </button>
        </form>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#b4b0a7]">
          {mode === 'login' ? (
            <>
              <button type="button" onClick={() => setMode('register')} className="hover:text-[#ecc472]">
                Create account
              </button>
              <button type="button" onClick={() => setMode('reset')} className="hover:text-[#ecc472]">
                Forgot password?
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setMode('login')} className="hover:text-[#ecc472]">
              Back to Sign In
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
