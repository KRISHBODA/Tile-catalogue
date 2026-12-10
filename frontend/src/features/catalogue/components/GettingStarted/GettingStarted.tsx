'use client';
import Link from 'next/link';
import { Check, X } from 'lucide-react';
import { useTranslation } from '@/context';
import { APP_ROUTES } from '@/constants/routes.constants';
import styles from '../Workspace/Workspace.module.css';

/** A short how-to for new users. Each step ticks itself off as the person does it. */
export function GettingStarted({
  designCount,
  basketCount,
  onAdd,
  onImport,
  onClose,
}: {
  designCount: number;
  basketCount: number;
  onAdd: () => void;
  onImport: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const steps = [
    {
      key: 'add',
      done: designCount > 0,
      action: (
        <>
          <button type="button" onClick={onAdd}>{t('catalogue.addDesign')}</button>
          <button type="button" onClick={onImport}>{t('catalogue.importTitle')}</button>
        </>
      ),
    },
    { key: 'tick', done: basketCount > 0, action: null },
    {
      key: 'pdf',
      done: false,
      action: basketCount > 0 ? <Link className={styles.stepLink} href={APP_ROUTES.CATALOGUES.BUILDER}>{t('catalogue.createPdf', { count: basketCount })}</Link> : null,
    },
    { key: 'client', done: false, optional: true, action: <Link className={styles.stepLink} href={APP_ROUTES.CLIENTS}>{t('nav.clients')}</Link> },
  ];
  return (
    <section className={styles.gettingStarted} aria-labelledby="getting-started-title">
      <header>
        <h2 id="getting-started-title">{t('catalogue.guide.title')}</h2>
        <button type="button" onClick={onClose} aria-label={t('catalogue.guide.hide')} title={t('catalogue.guide.hide')}><X size={17} /></button>
      </header>
      <ol>
        {steps.map((step, index) => (
          <li key={step.key} data-done={step.done || undefined}>
            <span className={styles.stepNumber} aria-hidden="true">{step.done ? <Check size={14} /> : index + 1}</span>
            <div>
              <strong>{t(`catalogue.guide.${step.key}.title`)}{step.optional && <em> ({t('clients.optional')})</em>}</strong>
              <p>{t(`catalogue.guide.${step.key}.text`)}</p>
              {step.action && <div className={styles.stepActions}>{step.action}</div>}
            </div>
            {step.done && <span className="sr-only">{t('catalogue.guide.done')}</span>}
          </li>
        ))}
      </ol>
    </section>
  );
}
