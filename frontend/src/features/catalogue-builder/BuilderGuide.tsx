'use client';
import { Check, X } from 'lucide-react';
import { useTranslation } from '@/context';
import styles from './builder.module.css';

/** A short how-to for the builder. Steps tick themselves off as the person does them. */
export function BuilderGuide({
  named,
  designCount,
  previewed,
  onClose,
}: {
  named: boolean;
  designCount: number;
  previewed: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const steps = [
    { key: 'name', done: named },
    { key: 'designs', done: designCount > 0, count: designCount },
    { key: 'layouts', done: false },
    { key: 'preview', done: previewed },
    { key: 'create', done: false },
  ];
  return (
    <section className={styles.guide} aria-labelledby="builder-guide-title">
      <header>
        <h2 id="builder-guide-title">{t('catalogueBuilder.guide.title')}</h2>
        <button type="button" onClick={onClose} aria-label={t('catalogueBuilder.guide.hide')} title={t('catalogueBuilder.guide.hide')}><X size={17} /></button>
      </header>
      <ol>
        {steps.map((step, index) => (
          <li key={step.key} data-done={step.done || undefined}>
            <span className={styles.guideNumber} aria-hidden="true">{step.done ? <Check size={14} /> : index + 1}</span>
            <div>
              <strong>{t(`catalogueBuilder.guide.${step.key}.title`)}</strong>
              <p>{t(`catalogueBuilder.guide.${step.key}.text`, { count: step.count ?? 0 })}</p>
            </div>
            {step.done && <span className="sr-only">{t('catalogueBuilder.guide.done')}</span>}
          </li>
        ))}
      </ol>
    </section>
  );
}
