'use client';

import { useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import MatchProfileFields, {
  EMPTY_MENTOR_ANSWERS,
  type MentorMatchAnswers,
} from './MatchProfileFields';
import styles from './CreateMentorForm.module.css';

const EMPTY = { name: '', email: '', expertise: '', bio: '', maxMentees: '' };

/** Admin-only: create a mentor's login and matching profile in one step. */
export default function CreateMentorForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [matching, setMatching] = useState<MentorMatchAnswers>(EMPTY_MENTOR_ANSWERS);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState<string | null>(null);

  const update = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setSaving(true);

    const res = await fetch('/api/admin/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: form.name,
        email: form.email,
        ...matching,
        expertise: form.expertise || undefined,
        bio: form.bio || undefined,
        maxMentees: form.maxMentees ? Number(form.maxMentees) : null,
      }),
    });
    const data = await res.json();
    setSaving(false);

    if (!res.ok) {
      setError(data.error ?? 'Could not create the mentor.');
      return;
    }

    setCreated(form.email.trim());
    setForm(EMPTY);
    setMatching(EMPTY_MENTOR_ANSWERS);
    router.refresh();
  };

  if (!open) {
    return (
      <button className={styles.openBtn} onClick={() => setOpen(true)}>
        + Add mentor
      </button>
    );
  }

  return (
    <form onSubmit={handleSubmit} className={styles.box}>
      <h2 className={styles.title}>Add mentor</h2>
      <p className={styles.hint}>
        Create the mentor&apos;s account here. There is no password: tell them to go to Sign in
        and enter this email, and they will get a sign-in link.
      </p>

      {created && (
        <div className={styles.success} role="status">
          Created <strong>{created}</strong>. They can now sign in with a link sent to that
          email.
        </div>
      )}

      <div className={styles.row}>
        <label className={styles.field}>
          Full name
          <input name="name" value={form.name} onChange={update} required />
        </label>
        <label className={styles.field}>
          Email
          <input name="email" type="email" value={form.email} onChange={update} required />
        </label>
      </div>

      <div className={styles.row}>
        <label className={styles.field}>
          Mentees they&apos;d like at a time
          <input
            name="maxMentees"
            type="number"
            min={1}
            value={form.maxMentees}
            onChange={update}
            placeholder="Blank = no limit"
          />
        </label>
      </div>

      <label className={styles.field}>
        Areas of expertise
        <input
          name="expertise"
          value={form.expertise}
          onChange={update}
          placeholder="e.g. Small business finance, nonprofit leadership"
        />
      </label>

      <label className={styles.field}>
        Short bio
        <textarea
          name="bio"
          value={form.bio}
          onChange={update}
          rows={3}
          maxLength={2000}
          placeholder="Background, industries, and the kind of mentee they work best with"
        />
      </label>

      <MatchProfileFields value={matching} onChange={setMatching} />

      {error && (
        <div className={styles.error} role="alert">
          {error}
        </div>
      )}

      <div className={styles.inline}>
        <button type="submit" className={styles.submit} disabled={saving}>
          {saving ? 'Creating…' : 'Create mentor'}
        </button>
        <button type="button" className={styles.secondary} onClick={() => setOpen(false)}>
          Close
        </button>
      </div>
    </form>
  );
}
