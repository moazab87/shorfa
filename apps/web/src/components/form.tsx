'use client';

import { type InputHTMLAttributes, type ReactNode, useId, useState } from 'react';

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string;
}

export function Field({ label, hint, error, id, ...input }: FieldProps) {
  const generated = useId();
  const inputId = id ?? generated;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined;
  return (
    <div className="field">
      <label htmlFor={inputId}>{label}</label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...input}
      />
      {hint && (
        <span id={hintId} className="field-hint">
          {hint}
        </span>
      )}
      {error && (
        <span id={errorId} className="field-error">
          {error}
        </span>
      )}
    </div>
  );
}

export function PasswordField(props: FieldProps & { showLabel: string; hideLabel: string }) {
  const { showLabel, hideLabel, ...field } = props;
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <Field {...field} type={visible ? 'text' : 'password'} />
      <button
        type="button"
        className="link-button"
        onClick={() => setVisible((v) => !v)}
        aria-pressed={visible}
      >
        {visible ? hideLabel : showLabel}
      </button>
    </div>
  );
}

export function Alert({
  kind,
  children,
}: {
  kind: 'error' | 'success' | 'info';
  children: ReactNode;
}) {
  return (
    <div className={`alert alert-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  );
}

export function SubmitButton({
  pending,
  label,
  workingLabel,
}: {
  pending: boolean;
  label: string;
  workingLabel: string;
}) {
  return (
    <button type="submit" className="button" disabled={pending} aria-busy={pending}>
      {pending ? workingLabel : label}
    </button>
  );
}
