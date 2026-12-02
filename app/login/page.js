'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { useTranslation } from '@/contexts/LanguageContext';
import '../projects/stage.css';
import { upper } from '@/lib/text';

export default function LoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  // Where to land after login: the protected page that sent us here, else profile.
  const nextParam = searchParams?.get('next');
  const nextUrl = nextParam && nextParam.startsWith('/') ? nextParam : '/profile';
  const { login, signInWithGoogle } = useAuth();
  const { t } = useTranslation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    const result = await login(email, password);

    if (result.success) {
      router.push(nextUrl);
    } else {
      setError(result.error);
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLoading(true);
    setError('');

    const result = await signInWithGoogle();

    if (result.success) {
      router.push(nextUrl);
    } else {
      setError(result.error);
      setLoading(false);
    }
  };

  return (
    <div className="sfa">
      <div className="inner">
        {/* Header */}
        <h1>{t('auth.login.title')}<span>.</span></h1>
        <p className="hint">MOAI</p>

        {/* Error Message */}
        {error && <div className="alert-err">{error}</div>}

        <form onSubmit={handleSubmit}>
          {/* Email */}
          <div className="field">
            <label htmlFor="email" className="flabel">
              {upper(t('auth.login.email'))}
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError('');
              }}
            />
          </div>

          {/* Password */}
          <div className="field">
            <label htmlFor="password" className="flabel">
              {upper(t('auth.login.password'))}
            </label>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError('');
              }}
            />
          </div>

          {/* Forgot Password */}
          <div className="field" style={{ textAlign: 'right' }}>
            <Link href="/auth/reset-password" style={{ fontSize: '13px' }}>
              {t('auth.login.forgotPassword')}
            </Link>
          </div>

          {/* Submit Button */}
          <button type="submit" disabled={loading} className="btn-main">
            {t('auth.login.button')}
          </button>
        </form>

        {/* Divider */}
        <div className="divider">{upper(t('common.or'))}</div>

        {/* Google Login */}
        <button onClick={handleGoogleLogin} disabled={loading} className="btn-ghost">
            <svg className="w-5 h-5 mr-2" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            {t('auth.login.google')}
        </button>

        {/* Sign Up Link */}
        <p className="note">
          {t('auth.login.noAccount')}{' '}
          <Link href="/signup" style={{ fontWeight: 600 }}>
            {t('auth.login.signupLink')}
          </Link>
        </p>
      </div>
    </div>
  );
}
