'use client';

import { useEffect, useState, FormEvent } from 'react';
import Link from 'next/link';
import { isRateLimitError, isUnknownAccountError, sendMagicLink } from '@/lib/supabase/auth';
import { SUPPORT_EMAIL } from '@/lib/contact';
import styles from './page.module.css';

const DEACTIVATED_MESSAGE =
  'This account has been deactivated. If your free access has ended, or you think this is a mistake, contact connect@motherstodaughters.org.';

const FREE_ENDED_MESSAGE =
  'Your free access ended when your join code expired, so this account is now deactivated. To choose a membership and reactivate it, contact connect@motherstodaughters.org.';

const LINK_INVALID_MESSAGE =
  'That sign-in link has expired or was already used. Enter your email and we will send a new one.';

type Status = 'idle' | 'sending' | 'sent' | 'error';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [errorMessage, setErrorMessage] = useState('');

  // Sent here after a deactivated account's session was ended, or from a bad link.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const message = params.get('expired')
      ? FREE_ENDED_MESSAGE
      : params.get('deactivated')
        ? DEACTIVATED_MESSAGE
        : params.get('link')
          ? LINK_INVALID_MESSAGE
          : '';
    if (message) {
      setStatus('error');
      setErrorMessage(message);
    }
  }, []);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setStatus('error');
      setErrorMessage('Enter the email address you joined with.');
      return;
    }

    setStatus('sending');
    setErrorMessage('');
    const { error } = await sendMagicLink(email);

    // An email with no account gets the same answer, so the form can't be
    // used to find out who is a member.
    if (error && !isUnknownAccountError(error.message)) {
      setStatus('error');
      setErrorMessage(
        isRateLimitError(error.message, error.status)
          ? 'A link was sent a moment ago. Wait a minute, then try again.'
          : /banned/i.test(error.message)
            ? DEACTIVATED_MESSAGE
            : 'We could not send the link. Try again in a minute.'
      );
      return;
    }
    setStatus('sent');
  };

  if (status === 'sent') {
    return (
      <>
        <div className={styles.header}>
          <Link href="/" className={styles.logoLink}>
            M2D
          </Link>
          <h1 className={styles.title}>Check your email</h1>
          <p className={styles.subtitle}>
            If there is an account for <strong>{email.trim()}</strong>, a sign-in link is on its
            way. Open it to sign in. The link works once and expires after an hour.
          </p>
        </div>

        <div className={styles.sentHelp}>
          <p>No email after a few minutes? Check your spam folder.</p>
          <p>
            New to M2D?{' '}
            <Link href="/register" className={styles.link}>
              Create your account with a join code
            </Link>{' '}
            first.
          </p>
          <p>
            Still stuck? Email{' '}
            <a href={`mailto:${SUPPORT_EMAIL}`} className={styles.link}>
              {SUPPORT_EMAIL}
            </a>
            .
          </p>
        </div>

        <button
          type="button"
          className={styles.secondaryButton}
          onClick={() => setStatus('idle')}
        >
          Use a different email
        </button>
      </>
    );
  }

  return (
    <>
      <div className={styles.header}>
        <Link href="/" className={styles.logoLink}>
          M2D
        </Link>
        <h1 className={styles.title}>Welcome back</h1>
        <p className={styles.subtitle}>
          Enter your email and we will send you a link to sign in. No password needed.
        </p>
      </div>

      <form onSubmit={handleSubmit} className={styles.form} noValidate>
        <div className={styles.field}>
          <label htmlFor="email">Email address</label>
          <input
            type="email"
            id="email"
            name="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
            placeholder="you@example.com"
          />
        </div>

        {status === 'error' && (
          <div className={styles.error} role="alert">
            {errorMessage}
          </div>
        )}

        <button type="submit" className={styles.submitButton} disabled={status === 'sending'}>
          {status === 'sending' ? 'Sending link…' : 'Email me a sign-in link'}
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
