import { useCallback, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import VeyaLogo from '../components/VeyaLogo.jsx';
import GoogleAuthButton from '../components/GoogleAuthButton.jsx';
import Attribution from '../components/Attribution.jsx';
import { authService } from '../services/index.js';
import { useAuthStore } from '../store/index.js';

export default function LoginPage() {
  const navigate = useNavigate();
  const { setUser, setToken } = useAuthStore();
  const [error, setError] = useState('');

  const handleGoogleLogin = useCallback(async (credential) => {
    try {
      setError('');
      const response = await authService.googleLogin(credential);
      setUser(response.data.data.user);
      await setToken(response.data.data.token);
      navigate('/home');
    } catch (requestError) {
      console.error('Google sign-in failed:', requestError);
      setError(requestError.response?.data?.message || 'Unable to sign in with Google. Please try again.');
    }
  }, [navigate, setToken, setUser]);

  return (
    <div className="min-h-[100dvh] bg-background lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(420px,0.95fr)]">
      <section className="hidden min-h-screen bg-[#111b21] px-12 py-14 text-white lg:flex lg:flex-col lg:justify-between">
        <VeyaLogo />
        <div className="max-w-lg">
          <p className="mb-3 text-sm font-semibold uppercase tracking-[0.25em] text-secondary">Private conversations</p>
          <h1 className="text-5xl font-bold leading-tight">A calmer way to stay connected.</h1>
          <p className="mt-5 text-lg text-[#b8c5cb]">Simple conversations, thoughtful privacy, and a space that feels like yours.</p>
          <div className="mt-10 grid gap-4 sm:grid-cols-3">
            {['Fast messaging', 'Private profiles', 'Works everywhere'].map((feature) => <div key={feature} className="rounded-xl border border-[#374045] bg-[#202c33] p-4 text-sm font-semibold">{feature}</div>)}
          </div>
        </div>
        <Attribution className="text-sm text-[#8696a0]" />
      </section>
      <section className="flex min-h-[100dvh] items-center justify-center px-4 py-8 sm:px-10 sm:py-10">
        <div className="w-full max-w-md">
          <Link to="/" className="mb-5 inline-flex items-center rounded-xl border border-gray-300 px-3 py-2 text-sm font-semibold text-textSecondary transition hover:border-primary hover:text-primary">
            Home
          </Link>
          <div className="mb-8 lg:hidden"><VeyaLogo /></div>
          <div className="mb-8">
            <h2 className="text-2xl font-bold text-textPrimary sm:text-3xl">Continue with Google</h2>
            <p className="mt-2 text-textSecondary">Sign in securely. Your account is created automatically the first time.</p>
          </div>
          {error && <div className="mb-5 rounded-lg border border-danger bg-danger bg-opacity-10 p-3 text-sm text-danger" role="alert">{error}</div>}
          <GoogleAuthButton onCredential={handleGoogleLogin} />
          <p className="mt-7 text-center text-sm text-textSecondary">Your session stays signed in on this device until you log out.</p>
          <Attribution className="mt-8 text-center text-sm lg:hidden" />
        </div>
      </section>
    </div>
  );
}
