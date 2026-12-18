"use client";

import { FormEvent, useState } from "react";
import Button from "@/components/ui/Button";
import { joinCodeStatus, type JoinCode, type JoinCodeStatus } from "@/lib/join-codes";
import styles from "./page.module.css";

const STATUS_LABEL: Record<JoinCodeStatus, string> = {
  active: "Active",
  used_up: "Used up",
  expired: "Expired",
  revoked: "Revoked",
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function JoinCodeManager({ initialCodes }: { initialCodes: JoinCode[] }) {
  const [codes, setCodes] = useState(initialCodes);
  const [role, setRole] = useState<"mentee" | "mentor">("mentee");
  const [label, setLabel] = useState("");
  const [maxUses, setMaxUses] = useState("1");
  const [expiresInDays, setExpiresInDays] = useState("30");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState<string | null>(null);

  async function create(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/join-codes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          label: label.trim() || undefined,
          maxUses: maxUses ? Number(maxUses) : null,
          expiresInDays: expiresInDays ? Number(expiresInDays) : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not create the code.");
      setCodes((prev) => [data.code, ...prev]);
      setLabel("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the code.");
    } finally {
      setBusy(false);
    }
  }

  async function setRevoked(code: JoinCode, revoked: boolean) {
    if (revoked && !confirm(`Revoke ${code.code}? Nobody will be able to sign up with it.`)) return;
    setError("");
    const res = await fetch(`/api/admin/join-codes/${code.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ revoked }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Could not update the code.");
      return;
    }
    setCodes((prev) => prev.map((c) => (c.id === code.id ? data.code : c)));
  }

  async function copy(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied((k) => (k === key ? null : k)), 1500);
    } catch {
      window.prompt("Copy this:", text);
    }
  }

  const signupLink = (code: string) => `${window.location.origin}/register?code=${code}`;

  return (
    <>
      <form className={styles.form} onSubmit={create}>
        <h2 className={styles.formTitle}>New code</h2>
        <fieldset className={styles.roleChoice}>
          <legend>This code is for</legend>
          {(["mentee", "mentor"] as const).map((r) => (
            <label key={r} className={`${styles.roleOption} ${role === r ? styles.roleOn : ""}`}>
              <input
                type="radio"
                name="code-role"
                value={r}
                checked={role === r}
                onChange={() => setRole(r)}
              />
              {r === "mentee" ? "Mentees" : "Mentors"}
            </label>
          ))}
        </fieldset>
        <div className={styles.fields}>
          <label className={styles.field}>
            <span>Who it&apos;s for (optional)</span>
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Spring cohort, or Jane D."
              maxLength={120}
            />
          </label>
          <label className={styles.field}>
            <span>How many sign-ups</span>
            <input
              type="number"
              min={1}
              value={maxUses}
              onChange={(e) => setMaxUses(e.target.value)}
              placeholder="No limit"
            />
          </label>
          <label className={styles.field}>
            <span>Expires after (days)</span>
            <input
              type="number"
              min={1}
              value={expiresInDays}
              onChange={(e) => setExpiresInDays(e.target.value)}
              placeholder="Never"
            />
          </label>
        </div>
        <p className={styles.hint}>Leave a number blank for no limit.</p>
        <div>
          <Button type="submit" size="sm" disabled={busy}>
            {busy ? "Creating…" : "Create code"}
          </Button>
        </div>
      </form>

      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      {codes.length === 0 ? (
        <p className={styles.empty}>No codes yet.</p>
      ) : (
        <ul className={styles.list}>
          {codes.map((c) => {
            const status = joinCodeStatus(c);
            return (
              <li key={c.id} className={styles.card}>
                <div className={styles.cardTop}>
                  <code className={styles.code}>{c.code}</code>
                  <span className={styles.rolePill}>{c.role === "mentor" ? "Mentor" : "Mentee"}</span>
                  <span className={`${styles.badge} ${styles[`badge_${status}`]}`}>
                    {STATUS_LABEL[status]}
                  </span>
                </div>
                {c.label && <p className={styles.label}>{c.label}</p>}
                <p className={styles.meta}>
                  {c.uses} of {c.max_uses ?? "unlimited"} used ·{" "}
                  {c.expires_at ? `expires ${formatDate(c.expires_at)}` : "never expires"} · made{" "}
                  {formatDate(c.created_at)}
                </p>
                <div className={styles.actions}>
                  <Button size="sm" variant="secondary" onClick={() => copy(c.code, `code-${c.id}`)}>
                    {copied === `code-${c.id}` ? "Copied" : "Copy code"}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => copy(signupLink(c.code), `link-${c.id}`)}
                  >
                    {copied === `link-${c.id}` ? "Copied" : "Copy sign-up link"}
                  </Button>
                  {c.revoked_at ? (
                    <Button size="sm" variant="ghost" onClick={() => setRevoked(c, false)}>
                      Restore
                    </Button>
                  ) : (
                    <Button size="sm" variant="ghost" onClick={() => setRevoked(c, true)}>
                      Revoke
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
