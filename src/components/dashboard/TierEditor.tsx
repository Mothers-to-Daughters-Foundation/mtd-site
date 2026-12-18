'use client';

import { useState } from 'react';
import { ageRangeLabel, formatPrice } from '@/lib/plan-eligibility';
import styles from './TierEditor.module.css';

type Audience = 'mentee' | 'mentor' | null;

/** Prices in cents. */
interface Tier {
  _id: string;
  name: string;
  slug: string;
  description: string;
  pricePerMonth: number;
  pricePerYear: number;
  audience: Audience;
  minAge: number | null;
  maxAge: number | null;
  isActive: boolean;
}

/** The form edits dollars and keeps blank number fields as ''. */
interface TierForm {
  name: string;
  slug: string;
  description: string;
  pricePerMonth: string;
  pricePerYear: string;
  audience: '' | 'mentee' | 'mentor';
  minAge: string;
  maxAge: string;
  isActive: boolean;
}

interface TierEditorProps {
  tiers: Tier[];
}

const emptyForm = (): TierForm => ({
  name: '',
  slug: '',
  description: '',
  pricePerMonth: '',
  pricePerYear: '',
  audience: '',
  minAge: '',
  maxAge: '',
  isActive: true,
});

const cents = (dollars: string) => (dollars.trim() ? Math.round(Number(dollars) * 100) : 0);
const ageOrNull = (v: string) => (v.trim() ? Number(v) : null);
const dollars = (c: number) => (c > 0 ? String(c / 100) : '');

function audienceText(t: Tier) {
  const who = t.audience === 'mentor' ? 'Mentors' : t.audience === 'mentee' ? 'Mentees' : 'Anyone';
  const ages = ageRangeLabel({ min_age: t.minAge, max_age: t.maxAge });
  return ages ? `${who}, ${ages.toLowerCase()}` : who;
}

function priceText(t: Tier) {
  const parts = [];
  if (t.pricePerYear > 0) parts.push(`${formatPrice(t.pricePerYear)}/yr`);
  if (t.pricePerMonth > 0) parts.push(`${formatPrice(t.pricePerMonth)}/mo`);
  return parts.length ? parts.join(' · ') : 'Free';
}

export default function TierEditor({ tiers: initialTiers }: TierEditorProps) {
  const [tiers, setTiers] = useState(initialTiers);
  const [showModal, setShowModal] = useState(false);
  const [editTier, setEditTier] = useState<Tier | null>(null);
  const [form, setForm] = useState<TierForm>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [msgType, setMsgType] = useState<'success' | 'error'>('success');

  const openNew = () => {
    setEditTier(null);
    setForm(emptyForm());
    setShowModal(true);
  };

  const openEdit = (tier: Tier) => {
    setEditTier(tier);
    setForm({
      name: tier.name,
      slug: tier.slug,
      description: tier.description,
      pricePerMonth: dollars(tier.pricePerMonth),
      pricePerYear: dollars(tier.pricePerYear),
      audience: tier.audience ?? '',
      minAge: tier.minAge != null ? String(tier.minAge) : '',
      maxAge: tier.maxAge != null ? String(tier.maxAge) : '',
      isActive: tier.isActive,
    });
    setShowModal(true);
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value, type } = e.target;
    setForm((f) => ({
      ...f,
      [name]: type === 'checkbox' ? (e.target as HTMLInputElement).checked : value,
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    const payload = {
      name: form.name,
      slug: form.slug,
      description: form.description,
      isActive: form.isActive,
      pricePerMonth: cents(form.pricePerMonth),
      pricePerYear: cents(form.pricePerYear),
      audience: form.audience || null,
      minAge: ageOrNull(form.minAge),
      maxAge: ageOrNull(form.maxAge),
    };

    let res: Response;
    if (editTier) {
      res = await fetch(`/api/admin/tiers/${editTier._id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } else {
      res = await fetch('/api/admin/tiers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    }

    const data = await res.json();
    setSaving(false);

    if (!res.ok) {
      setMsgType('error');
      setMsg(data.error ?? 'Failed to save tier');
      return;
    }

    setMsgType('success');
    setMsg(editTier ? 'Tier updated.' : 'Tier created.');

    if (editTier) {
      setTiers((prev) =>
        prev.map((t) => (t._id === editTier._id ? { ...t, ...payload } : t))
      );
    } else {
      const plan = data.plan ?? data;
      setTiers((prev) => [...prev, { ...payload, _id: plan.id ?? plan._id }]);
    }

    setShowModal(false);
    setTimeout(() => setMsg(''), 3000);
  };

  const handleToggle = async (tier: Tier) => {
    const res = await fetch(`/api/admin/tiers/${tier._id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !tier.isActive }),
    });
    if (res.ok) {
      setTiers((prev) =>
        prev.map((t) =>
          t._id === tier._id ? { ...t, isActive: !tier.isActive } : t
        )
      );
    }
  };

  return (
    <div>
      {msg && (
        <div className={`${styles.alert} ${styles[`alert-${msgType}`]}`}>{msg}</div>
      )}

      <div className={styles.toolbar}>
        <button onClick={openNew} className={styles.newBtn}>
          + New Tier
        </button>
      </div>

      <div className={styles.tableWrapper}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Name</th>
              <th>For</th>
              <th>Price</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {tiers.length === 0 && (
              <tr>
                <td colSpan={5} className={styles.emptyCell}>
                  No tiers yet. Create one above.
                </td>
              </tr>
            )}
            {tiers.map((tier) => (
              <tr key={tier._id}>
                <td className={styles.nameCell}>
                  {tier.name}
                  <div className={styles.slugCell}>{tier.slug}</div>
                </td>
                <td>{audienceText(tier)}</td>
                <td>{priceText(tier)}</td>
                <td>
                  <span
                    className={`${styles.badge} ${tier.isActive ? styles.badgeActive : styles.badgeInactive}`}
                  >
                    {tier.isActive ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td className={styles.actions}>
                  <button
                    onClick={() => openEdit(tier)}
                    className={styles.editBtn}
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleToggle(tier)}
                    className={`${styles.toggleBtn} ${tier.isActive ? styles.toggleBtnDeactivate : styles.toggleBtnActivate}`}
                  >
                    {tier.isActive ? 'Deactivate' : 'Activate'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className={styles.modalOverlay} onClick={() => setShowModal(false)}>
          <div
            className={styles.modal}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            <div className={styles.modalHeader}>
              <h2 className={styles.modalTitle}>
                {editTier ? 'Edit Tier' : 'New Tier'}
              </h2>
              <button
                onClick={() => setShowModal(false)}
                className={styles.closeBtn}
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            <div className={styles.modalBody}>
              <div className={styles.row}>
                <div className={styles.field}>
                  <label>Name *</label>
                  <input name="name" value={form.name} onChange={handleChange} />
                </div>
                <div className={styles.field}>
                  <label>Slug *</label>
                  <input name="slug" value={form.slug} onChange={handleChange} placeholder="e.g. basic-mentee" />
                </div>
              </div>
              <div className={styles.field}>
                <label>Description</label>
                <textarea
                  name="description"
                  value={form.description}
                  onChange={handleChange}
                  rows={2}
                />
              </div>
              <div className={styles.row}>
                <div className={styles.field}>
                  <label htmlFor="tier-year">Price per year ($)</label>
                  <input
                    id="tier-year"
                    type="number"
                    name="pricePerYear"
                    value={form.pricePerYear}
                    onChange={handleChange}
                    min={0}
                    step={0.01}
                    placeholder="Blank: no annual option"
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="tier-month">Price per month ($)</label>
                  <input
                    id="tier-month"
                    type="number"
                    name="pricePerMonth"
                    value={form.pricePerMonth}
                    onChange={handleChange}
                    min={0}
                    step={0.01}
                    placeholder="Blank: annual only"
                  />
                </div>
              </div>
              <div className={styles.row}>
                <div className={styles.field}>
                  <label htmlFor="tier-audience">Who can choose it</label>
                  <select id="tier-audience" name="audience" value={form.audience} onChange={handleChange}>
                    <option value="">Anyone</option>
                    <option value="mentee">Mentees</option>
                    <option value="mentor">Mentors</option>
                  </select>
                </div>
                <div className={styles.field}>
                  <label htmlFor="tier-min">Youngest age</label>
                  <input
                    id="tier-min"
                    type="number"
                    name="minAge"
                    value={form.minAge}
                    onChange={handleChange}
                    min={0}
                    max={120}
                    placeholder="Any"
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="tier-max">Oldest age</label>
                  <input
                    id="tier-max"
                    type="number"
                    name="maxAge"
                    value={form.maxAge}
                    onChange={handleChange}
                    min={0}
                    max={120}
                    placeholder="Any"
                  />
                </div>
              </div>
              <small className={styles.hint}>
                Members only see plans for their role and age group. Leave both prices blank for
                a free plan.
              </small>
              <div className={styles.checkboxRow}>
                <label className={styles.checkboxLabel}>
                  <input
                    type="checkbox"
                    name="isActive"
                    checked={form.isActive}
                    onChange={handleChange}
                  />
                  Active (visible to users)
                </label>
              </div>
            </div>

            <div className={styles.modalFooter}>
              <button
                onClick={() => setShowModal(false)}
                className={styles.cancelBtn}
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                className={styles.saveBtn}
                disabled={saving || !form.name || !form.slug}
              >
                {saving ? 'Saving…' : editTier ? 'Save Changes' : 'Create Tier'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
