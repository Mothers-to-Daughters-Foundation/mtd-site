'use client';

import styles from './Switch.module.css';

interface SwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  /** Visible label. Use `hideLabel` to show only the switch. */
  label: string;
  /** Text after the switch, e.g. "Active" / "Legacy member". */
  stateText?: [on: string, off: string];
  hideLabel?: boolean;
  disabled?: boolean;
  id?: string;
}

/** An on/off slider. Keyboard: Tab to it, Space or Enter toggles. */
export default function Switch({
  checked,
  onChange,
  label,
  stateText,
  hideLabel,
  disabled,
  id,
}: SwitchProps) {
  return (
    <span className={styles.wrap}>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={hideLabel ? label : undefined}
        disabled={disabled}
        className={`${styles.track} ${checked ? styles.on : ''}`}
        onClick={() => onChange(!checked)}
      >
        <span className={styles.thumb} aria-hidden="true" />
      </button>
      {!hideLabel && (
        <label htmlFor={id} className={styles.label}>
          {label}
        </label>
      )}
      {stateText && (
        <span className={styles.state} aria-hidden="true">
          {checked ? stateText[0] : stateText[1]}
        </span>
      )}
    </span>
  );
}
