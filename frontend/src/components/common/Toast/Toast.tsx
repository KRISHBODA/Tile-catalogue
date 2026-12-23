"use client";

import { useEffect } from "react";
import { CheckCircle2, X } from "lucide-react";
import styles from "./Toast.module.css";

export interface ToastProps {
  message: string;
  onClose: () => void;
  dismissLabel: string;
  durationMs?: number;
}

export function Toast({
  message,
  onClose,
  dismissLabel,
  durationMs = 4500,
}: ToastProps) {
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(onClose, durationMs);
    return () => window.clearTimeout(timer);
  }, [message, durationMs, onClose]);

  if (!message) return null;

  return (
    <div className={styles.toast} role="status" aria-live="polite">
      <CheckCircle2 size={18} className={styles.icon} aria-hidden="true" />
      <span className={styles.message}>{message}</span>
      <button
        type="button"
        className={styles.close}
        onClick={onClose}
        aria-label={dismissLabel}
      >
        <X size={15} />
      </button>
    </div>
  );
}
