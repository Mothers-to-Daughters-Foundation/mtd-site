'use client';

import { useEffect, useState, FormEvent } from 'react';
import Link from 'next/link';
import { sendMagicLink } from '@/lib/supabase/auth';
import { SUPPORT_EMAIL } from '@/lib/contact';
import styles from './page.module.css';

export default function RegisterPage() {
  const [formData, setFormData] = useState({
    joinCode: '',
    email: '',
  });
  const [status, setStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
  const [linkFailed, setLinkFailed] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Invite links look like /register?code=ABCD-EFGH; fill the code in for them.
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get('code');
    if (code) setFormData((prev) => ({ ...prev, joinCode: code.toUpperCase() }));
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage('');

    if (!formData.joinCode.trim()) {
      setErrorMessage('Enter the join code the M2D team gave you.');
      return;
    }

    setStatus('submitting');

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          joinCode: formData.joinCode,
          email: formData.email.trim(),
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setStatus('error');
        setErrorMessage(data.error ?? 'Registration failed. Please try again.');
        return;
      }

      // No passwords: email a sign-in link that opens onboarding.
      const { error: linkError } = await sendMagicLink(formData.email, '/dashboard/onboarding');
      setLinkFailed(Boolean(linkError));
      setStatus('success');
    } catch {
      setStatus('error');
      setErrorMessage('An unexpected error occurred. Please try again.');
    }
  };

  if (status === 'success') {
    return (
      <div className={styles.successMessage}>
        <h2>Account created! Check your email</h2>
        {linkFailed ? (
          <p>
            We could not send your sign-in link just now. Go to{' '}
            <Link href="/login" className={styles.link}>
              Sign in
            </Link>{' '}
            in a minute and enter <strong>{formData.email.trim()}</strong> to get one.
          </p>
        ) : (
          <p>
            We sent a sign-in link to <strong>{formData.email.trim()}</strong>. Open it to set up
            your profile. No email after a few minutes? Check your spam folder,
            or email{' '}
            <a href={`mailto:${SUPPORT_EMAIL}`} className={styles.link}>
              {SUPPORT_EMAIL}
            </a>
            .
          </p>
        )}
      </div>
    );
  }

  return (
    <>
      <div className={styles.header}>
        <Link href="/" className={styles.logoLink}>
          M2D
        </Link>
        <h1 className={styles.title}>Create your account</h1>
        <p className={styles.subtitle}>
          Joining is by invitation. Use the join code the M2D team sent you.
        </p>
      </div>

      <form onSubmit={handleSubmit} className={styles.form} noValidate>
        <div className={styles.field}>
          <label htmlFor="joinCode">Join code</label>
          <input
            type="text"
            id="joinCode"
            name="joinCode"
            value={formData.joinCode}
            onChange={handleChange}
            required
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="ABCD-EFGH"
          />
        </div>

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
          <p className={styles.hint}>
            You will sign in with a link sent to this email. There is no password to remember.
          </p>
        </div>

        {(status === 'error' || errorMessage) && (
          <div className={styles.error} role="alert">
            {errorMessage}
          </div>
        )}

        <button
          type="submit"
          className={styles.submitButton}
          disabled={status === 'submitting'}
        >
          {status === 'submitting' ? 'Creating account…' : 'Create Account'}
        </button>
      </form>

      <p className={styles.footer}>
        Need a code?{' '}
        <Link href="/contact" className={styles.link}>
          Contact us
        </Link>
      </p>

      <p className={styles.footer}>
        Mentors and mentees both join with a code from the M2D team.
      </p>

      <p className={styles.footer}>
        Already have an account?{' '}
        <Link href="/login" className={styles.link}>
          Sign in
        </Link>
      </p>
    </>
  );
}
