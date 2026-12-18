'use client';

import { useEffect, useState, FormEvent } from 'react';
import Switch from '@/components/ui/Switch';
import { createClient } from '@/lib/supabase/client';
import AvatarUpload from '@/components/dashboard/AvatarUpload';
import ChangePasswordForm from '@/components/dashboard/ChangePasswordForm';
import MatchProfileFields, {
  EMPTY_MENTOR_ANSWERS,
  type MentorMatchAnswers,
} from '@/components/dashboard/MatchProfileFields';
import styles from './page.module.css';
import ContactFields, {
  contactFromStored,
  contactProblem,
  contactToStored,
  type ContactValues,
} from '@/components/contact/ContactFields';

export default function MentorProfilePage() {
  const supabase = createClient();

  const [userId, setUserId] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    name: '',
    bio: '',
    location: '',
    expertise: '',
    availability: '',
    maxMentees: '',
  });

  const [matching, setMatching] = useState<MentorMatchAnswers>(EMPTY_MENTOR_ANSWERS);

  const [status, setStatus] = useState<
    'idle' | 'saving' | 'saved' | 'error'
  >('idle');

  const [error, setError] = useState('');
  const [contact, setContact] = useState<ContactValues>(contactFromStored({}));
  const [availableForMatching, setAvailableForMatching] = useState(true);
  const [matchingNote, setMatchingNote] = useState('');

  useEffect(() => {
    async function loadProfile() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) return;

      setUserId(user.id);

      const { data, error } = await supabase
        .from('user_profiles')
        .select('*')
        .eq('id', user.id)
        .single();

      if (error || !data) return;

      setAvatarUrl(data.avatar_url ?? null);
      setAvailableForMatching(data.available_for_matching !== false);

      setMatching({
        careerAreas: data.career_areas ?? [],
        motivations: data.motivations ?? [],
        careerGoals: data.career_goals ?? [],
        successValues: data.success_values ?? [],
        opportunityValues: data.opportunity_values ?? [],
      });

      setContact(contactFromStored(data));

      setFormData({
        name: data.full_name ?? '',
        bio: data.bio ?? '',
        location: [data.city, data.country]
          .filter(Boolean)
          .join(', '),
        expertise: data.expertise ?? '',
        availability: data.availability ?? '',
        maxMentees: data.max_mentees != null ? String(data.max_mentees) : '',
      });
    }

    loadProfile();
  }, [supabase]);


  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    setFormData((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const handleSubmit = async (
    e: FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();

    if (!userId) return;

    const contactIssue = contactProblem(contact);
    if (contactIssue) {
      setStatus('error');
      setError(contactIssue);
      return;
    }

    setStatus('saving');
    setError('');

    try {
      const [city, country] = formData.location
        .split(',')
        .map((v) => v.trim());

      const { error } = await supabase
        .from('user_profiles')
        .update({
          full_name: formData.name,
          bio: formData.bio,
          ...contactToStored(contact),
          city: city || null,
          country: country || null,
          expertise: formData.expertise,
          availability: formData.availability,
          career_areas: matching.careerAreas,
          motivations: matching.motivations,
          career_goals: matching.careerGoals,
          success_values: matching.successValues,
          opportunity_values: matching.opportunityValues,
          max_mentees: formData.maxMentees ? Number(formData.maxMentees) : null,
        })
        .eq('id', userId);

      if (error) throw error;

      setStatus('saved');

      setTimeout(() => {
        setStatus('idle');
      }, 2500);
    } catch (err) {
      setStatus('error');

      setError(
        err instanceof Error
          ? err.message
          : 'Failed to save profile'
      );
    }
  };

  // Saves at once. Off = legacy member: still in M2D, just no new mentees.
  const toggleMatching = async (on: boolean) => {
    if (!userId) return;
    setAvailableForMatching(on);
    setMatchingNote('');
    const { error: saveError } = await supabase
      .from('user_profiles')
      .update({ available_for_matching: on })
      .eq('id', userId);
    if (saveError) {
      setAvailableForMatching(!on);
      setMatchingNote('Could not save. Please try again.');
      return;
    }
    setMatchingNote(
      on
        ? 'You are active for matching.'
        : 'You are now a legacy member. Your current mentees stay with you; you won’t get new matches.'
    );
  };

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.title}>My Profile</h1>

        <p className={styles.subtitle}>
          Update your mentor information
        </p>
      </div>

      <section className={styles.matchingCard} aria-labelledby="matching-heading">
        <h2 id="matching-heading" className={styles.matchingTitle}>
          Mentor matching
        </h2>
        <Switch
          id="available-for-matching"
          checked={availableForMatching}
          onChange={toggleMatching}
          label="Active for matching"
          stateText={['On', 'Off: legacy member']}
          disabled={!userId}
        />
        <p className={styles.matchingHelp}>
          Turn this off to become a legacy member. You stay in the M2D community and keep your
          current mentees, but we won&apos;t match you with new ones.
        </p>
        <p className={styles.matchingHelp} role="status">
          {matchingNote}
        </p>
      </section>

      <form
        onSubmit={handleSubmit}
        className={styles.form}
      >
        {userId && (
          <AvatarUpload
            userId={userId}
            initialUrl={avatarUrl}
            name={formData.name}
          />
        )}

        <div className={styles.field}>
          <label htmlFor="name">Full Name</label>

          <input
            id="name"
            name="name"
            type="text"
            value={formData.name}
            onChange={handleChange}
          />
        </div>

        <div className={styles.field}>
          <label htmlFor="bio">Bio</label>

          <textarea
            id="bio"
            name="bio"
            rows={4}
            value={formData.bio}
            onChange={handleChange}
            placeholder="Tell mentees about yourself and your experience..."
          />
        </div>

        <div className={styles.row}>
          <div className={styles.field}>
            <label htmlFor="location">Location</label>

            <input
              id="location"
              name="location"
              type="text"
              value={formData.location}
              onChange={handleChange}
              placeholder="City, Country"
            />
          </div>
        </div>

        <ContactFields value={contact} onChange={setContact} />

        <div className={styles.field}>
          <label htmlFor="expertise">
            Areas of Expertise
          </label>

          <input
            id="expertise"
            name="expertise"
            type="text"
            value={formData.expertise}
            onChange={handleChange}
            placeholder="e.g. Career Development, Leadership, STEM"
          />
        </div>

        <div className={styles.field}>
          <label>How you&apos;re matched with mentees</label>
          <MatchProfileFields value={matching} onChange={setMatching} voice="you" />
        </div>

        <div className={styles.field}>
          <label htmlFor="availability">
            Availability
          </label>

          <input
            id="availability"
            name="availability"
            type="text"
            value={formData.availability}
            onChange={handleChange}
            placeholder="e.g. Weekends, evenings after 6 PM"
          />
        </div>

        <div className={styles.field}>
          <label htmlFor="maxMentees">
            Maximum mentees at a time
          </label>

          <input
            id="maxMentees"
            name="maxMentees"
            type="number"
            min={1}
            value={formData.maxMentees}
            onChange={handleChange}
            placeholder="Leave blank for no limit"
          />
        </div>

        {status === 'error' && (
          <div
            className={styles.error}
            role="alert"
          >
            {error}
          </div>
        )}

        {status === 'saved' && (
          <div
            className={styles.success}
            role="status"
          >
            Profile saved successfully!
          </div>
        )}

        <button
          type="submit"
          className={styles.submitBtn}
          disabled={status === 'saving'}
        >
          {status === 'saving'
            ? 'Saving...'
            : 'Save Profile'}
        </button>
      </form>

      <ChangePasswordForm styles={styles} />
    </div>
  );
}