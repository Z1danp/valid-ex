import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Flask, WarningCircle } from 'iconoir-react';
import type { LoginRequest } from '@/lib/api';
import {
  getAuthErrorMessage,
  getSafeRedirectPath,
  useAuth,
} from './hooks/useAuth';

export default function LoginPage() {
  const { user, isLoading: isAuthLoading, login } = useAuth();
  const [credentials, setCredentials] = useState<LoginRequest>({
    email: '',
    password: '',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const redirectPath = getSafeRedirectPath(location.state);

  useEffect(() => {
    document.title = 'Sign In | Valid-Ex';
  }, []);

  if (!isAuthLoading && user) {
    return <Navigate to={redirectPath} replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const cleanEmail = credentials.email.trim();
    if (!cleanEmail || !credentials.password) {
      setErrorMessage('Email and password are required.');
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      await login({
        email: cleanEmail,
        password: credentials.password,
      });
      navigate(redirectPath, { replace: true });
    } catch (err) {
      setErrorMessage(getAuthErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="max-w-sm w-full bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-6">
        <header className="space-y-2 text-center">
          <div
            aria-hidden="true"
            className="w-10 h-10 rounded-lg bg-slate-900 text-white flex items-center justify-center mx-auto shadow-sm"
          >
            <Flask className="w-5 h-5 text-emerald-400" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-bold text-slate-900 tracking-tight">Valid-Ex</h1>
          <p className="text-xs text-slate-600">
            ISO/IEC 17025 Calibration &amp; Metrology Validation
          </p>
        </header>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <div className="space-y-1">
            <label htmlFor="login-email" className="block font-medium text-slate-700">
              Analyst Email
            </label>
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="username"
              placeholder="analyst@lab.org"
              value={credentials.email}
              onChange={(e) => {
                setErrorMessage(null);
                setCredentials((prev) => ({ ...prev, email: e.target.value }));
              }}
              className="w-full min-h-11 px-3 py-2 rounded-lg border border-slate-400 bg-white font-mono text-sm text-slate-900 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
              required
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="login-password" className="block font-medium text-slate-700">
              Password
            </label>
            <input
              id="login-password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={credentials.password}
              onChange={(e) => {
                setErrorMessage(null);
                setCredentials((prev) => ({ ...prev, password: e.target.value }));
              }}
              className="w-full min-h-11 px-3 py-2 rounded-lg border border-slate-400 bg-white font-mono text-sm text-slate-900 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
              required
            />
          </div>

          {errorMessage && (
            <p
              role="alert"
              className="flex items-start gap-1.5 rounded-lg border border-red-700 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
            >
              <WarningCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMessage}</span>
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting || isAuthLoading}
            className="w-full min-h-11 py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 disabled:cursor-not-allowed text-white font-medium text-sm flex items-center justify-center transition-colors shadow-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            {isSubmitting ? 'Signing in...' : 'Sign in to Workspace'}
          </button>
        </form>

        <div className="pt-2 border-t border-slate-200 text-center">
          <p className="text-xs text-slate-600">
            Don&apos;t have an account?{' '}
            <Link
              to="/register"
              className="inline-flex items-center min-h-11 px-1 font-semibold text-slate-900 underline underline-offset-4 hover:text-slate-700 rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
