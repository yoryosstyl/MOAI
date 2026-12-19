'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { pb } from '@/lib/pb';
import { useTranslation } from '@/contexts/LanguageContext';

export default function ResetPasswordPage() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  // Set when the page was opened from the link in the email (#token=...).
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    const found = new URLSearchParams(window.location.hash.slice(1)).get('token');
    if (!found) return;
    setToken(found);
    // Keep the one-time key out of the address bar and the browser history.
    window.history.replaceState(null, '', window.location.pathname);
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess(false);

    try {
      if (token) {
        if (password.length < 8) {
          setError(t('validation.minLength').replace('{min}', '8'));
          return;
        }
        if (password !== confirmPassword) {
          setError(t('validation.passwordMatch'));
          return;
        }
        await pb.collection('users').confirmPasswordReset(token, password, confirmPassword);
      } else {
        // The server answers the same whether or not the address has an account.
        await pb.collection('users').requestPasswordReset(email);
      }
      setSuccess(true);
      setEmail('');
    } catch (err) {
      console.error('Error resetting password:', err);

      if (token) setError(t('auth.resetPassword.errors.expired'));
      else if (err?.response?.data?.email) setError(t('auth.resetPassword.errors.invalidEmail'));
      else if (err?.status === 429) setError(t('auth.resetPassword.errors.tooManyRequests'));
      else setError(t('auth.resetPassword.errors.generic'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <h2 className="mt-6 text-center text-3xl font-extrabold text-gray-900">
          {t(token ? 'auth.resetPassword.newTitle' : 'auth.resetPassword.title')}
        </h2>
        <p className="mt-2 text-center text-sm text-gray-600">
          {t(token ? 'auth.resetPassword.newDescription' : 'auth.resetPassword.description')}
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-4 shadow sm:rounded-lg sm:px-10">
          {success && (
            <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded-md">
              <div className="flex items-start">
                <svg className="w-5 h-5 text-green-600 mt-0.5 mr-3" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                </svg>
                <div>
                  <p className="text-sm text-green-800 font-medium">
                    {t(token ? 'auth.resetPassword.newSuccess' : 'auth.resetPassword.success')}
                  </p>
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-md">
              <p className="text-sm text-red-600">{error}</p>
            </div>
          )}

          {!(token && success) && <form onSubmit={handleSubmit} className="space-y-6">
            {token && (
              <>
                {[
                  ['password', t('auth.changePassword.newPassword'), password, setPassword],
                  ['confirmPassword', t('auth.changePassword.confirmPassword'), confirmPassword, setConfirmPassword],
                ].map(([name, label, value, onChange]) => (
                  <div key={name}>
                    <label htmlFor={name} className="block text-sm font-medium text-gray-700">
                      {label}
                    </label>
                    <div className="mt-1">
                      <input
                        id={name}
                        name={name}
                        type="password"
                        autoComplete="new-password"
                        required
                        value={value}
                        onChange={(e) => onChange(e.target.value)}
                        className="appearance-none block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                      />
                    </div>
                  </div>
                ))}
              </>
            )}

            {!token && (
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-gray-700">
                  {t('auth.resetPassword.email')}
                </label>
                <div className="mt-1">
                  <input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="appearance-none block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                    placeholder="you@example.com"
                  />
                </div>
              </div>
            )}

            <div>
              <button
                type="submit"
                disabled={loading}
                className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? t('common.loading') : t(token ? 'auth.resetPassword.newButton' : 'auth.resetPassword.button')}
              </button>
            </div>
          </form>}

          <div className="mt-6">
            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-gray-300" />
              </div>
              <div className="relative flex justify-center text-sm">
                <span className="px-2 bg-white text-gray-500">{t('common.or')}</span>
              </div>
            </div>

            <div className="mt-6 flex flex-col space-y-3">
              <Link
                href="/login"
                className="text-center text-sm text-blue-600 hover:text-blue-800"
              >
                {t('auth.resetPassword.backToLogin')}
              </Link>
              <Link
                href="/signup"
                className="text-center text-sm text-gray-600 hover:text-gray-800"
              >
                {t('auth.resetPassword.noAccount')}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
