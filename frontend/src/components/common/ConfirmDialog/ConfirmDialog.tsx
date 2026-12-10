"use client";

import React, { useEffect, useRef } from "react";
import { useTranslation } from "@/context";
import styles from "./ConfirmDialog.module.css";

export interface ConfirmDialogProps {
  title: string;
  message: string;
  confirmLabel: string;
  /** Style the confirm button as a destructive (red) action. */
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** The app's own yes/no question, used in place of the browser's built-in confirm box. */
export function ConfirmDialog({ title, message, confirmLabel, danger = false, busy = false, onConfirm, onCancel }: ConfirmDialogProps) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    // Start on the safe choice, so pressing Enter by accident does not delete anything.
    cancelRef.current?.focus();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      role="alertdialog"
      aria-labelledby="confirm-title"
      aria-describedby="confirm-message"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onCancel();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
    >
      <h2 id="confirm-title">{title}</h2>
      <p id="confirm-message">{message}</p>
      <footer>
        <button type="button" ref={cancelRef} onClick={onCancel} disabled={busy}>{t("common.cancel")}</button>
        <button type="button" className={danger ? styles.danger : styles.primary} onClick={onConfirm} disabled={busy}>
          {confirmLabel}
        </button>
      </footer>
    </dialog>
  );
}
