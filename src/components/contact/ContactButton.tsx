'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { SUPPORT_EMAIL } from '@/lib/contact';
import styles from './ContactButton.module.css';

/**
 * Fixed "Contact us" button on every page. Opens a small panel with the M2D
 * support address, a mailto link, and a copy button for people without a
 * mail app set up.
 */
export default function ContactButton() {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const panelId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onClick = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [open]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(SUPPORT_EMAIL);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* the address is on screen to copy by hand */
    }
  };

  return (
    <div className={styles.wrap} ref={wrapRef}>
      {open && (
        <div className={styles.panel} id={panelId} role="region" aria-label="Contact M2D">
          <p className={styles.title}>Questions? Email the M2D team</p>
          <p className={styles.address}>{SUPPORT_EMAIL}</p>
          <div className={styles.actions}>
            <a className={styles.primary} href={`mailto:${SUPPORT_EMAIL}`}>
              Email us
            </a>
            <button type="button" className={styles.secondary} onClick={copy}>
              {copied ? 'Copied' : 'Copy address'}
            </button>
          </div>
          <span className={styles.srOnly} aria-live="polite">
            {copied ? 'Email address copied' : ''}
          </span>
        </div>
      )}
      <button
        ref={buttonRef}
        type="button"
        className={styles.launcher}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
      >
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="m3 7 9 6 9-6" />
        </svg>
        <span>Contact us</span>
      </button>
    </div>
  );
}
