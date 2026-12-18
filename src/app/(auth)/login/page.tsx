'use client';

import { useEffect, useState, FormEvent } from 'react';
import Link from 'next/link';
import { signIn } from '@/lib/supabase/auth';
import { useRouter } from 'next/navigation';
import styles from './page.module.css';

const DEACTIVATED_MESSAGE =
  'This account has been deactivated. If your free access has ended, or you think this is a mistake, contact connect@motherstodaughters.org.';

const FREE_ENDED_MESSAGE =
  'Your free access ended when your join code expired, so this account is now deactivated. To choose a membership and reactivate it, contact connect@motherstodaughters.org.';

export default function LoginPage() {
  const router = useRouter();
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [status, setStatus] = useState<'idle' | 'submitting' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');

  // Sent here after a deactivated account's session was ended.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('expired')) {
      setStatus('error');
      setErrorMessage(FREE_ENDED_MESSAGE);
    } else if (params.get('deactivated')) {
      setStatus('error');
      setErrorMessage(DEACTIVATED_MESSAGE);
    }
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();

  setStatus("submitting");
  setErrorMessage("");

  const { error } = await signIn(
    formData.email,
    formData.password
  );

  if (error) {
    setStatus("error");
    setErrorMessage(
      /banned/i.test(error.message) ? DEACTIVATED_MESSAGE : error.message
    );
    return;
  }

  router.push("/dashboard");
};

  return (
    <>
      <div className={styles.header}>
        <Link href="/" className={styles.logoLink}>
          M2D
        </Link>
        <h1 className={styles.title}>Welcome back</h1>
        <p className={styles.subtitle}>Sign in to your account</p>
      </div>

      <form onSubmit={handleSubmit} className={styles.form} noValidate>
        <div className={styles.field}>
          <label htmlFor="email">Email address</label>
          <input
            type="email"
            id="email"
            name="email"
            value={formData.email}
            onChange={handleChange}
            required
            autoComplete="email"
            placeholder="you@example.com"
          />
        </div>

        <div className={styles.field}>
          <div className={styles.labelRow}>
            <label htmlFor="password">Password</label>
            <Link href="/forgot-password" className={styles.smallLink}>
              Forgot password?
            </Link>
          </div>
          <input
            type="password"
            id="password"
            name="password"
            value={formData.password}
            onChange={handleChange}
            required
            autoComplete="current-password"
            placeholder="••••••••"
          />
        </div>

        {status === 'error' && (
          <div className={styles.error} role="alert">
            {errorMessage}
          </div>
        )}

        <button
          type="submit"
          className={styles.submitButton}
          disabled={status === 'submitting'}
        >
          {status === 'submitting' ? 'Signing in…' : 'Sign In'}
        </button>
      </form>

      <p className={styles.footer}>
        Have a join code?{' '}
        <Link href="/register" className={styles.link}>
          Create your account
        </Link>
      </p>
    </>
  );
}