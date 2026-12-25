'use client';
import {useEffect,useRef,type KeyboardEvent,type ReactNode} from 'react';
import {X} from 'lucide-react';
import {useTranslation} from '@/context';
import styles from './Workspace.module.css';
export function Dialog({title,onClose,children,footer,busy=false}:{title:string;onClose:()=>void;children:ReactNode;footer?:ReactNode;busy?:boolean}) {
 const ref=useRef<HTMLDialogElement>(null);const {t}=useTranslation();
 useEffect(()=>{const node=ref.current;node?.showModal();node?.querySelector<HTMLElement>('[data-autofocus]')?.focus();return()=>node?.close();},[]);
 // Enter in a field runs the main button. Escape is handled here because the browser force-closes a dialog on a repeated Escape, bypassing onClose.
 const onKeyDown=(e:KeyboardEvent<HTMLDialogElement>)=>{const target=e.target as HTMLElement;
  if(e.defaultPrevented||e.nativeEvent.isComposing||target.closest('dialog')!==ref.current)return;
  if(e.key==='Escape'){if(target.matches('input[type=search]')&&(target as HTMLInputElement).value)return;e.preventDefault();if(!busy&&!e.repeat)onClose();}
  if(e.key==='Enter'&&!e.repeat&&target.matches('input:not([type=search],[type=radio],[type=file])')&&!target.closest('[data-enter-off]')){e.preventDefault();ref.current?.querySelector<HTMLButtonElement>(':scope>footer button.'+styles.primary)?.click();}
 };
 return <dialog ref={ref} className={`${styles.dialog} ${styles.workspace}`} aria-label={title} onKeyDown={onKeyDown} onCancel={e=>{e.preventDefault();e.stopPropagation();if(!busy)onClose();}}><header><h2>{title}</h2><button type="button" disabled={busy} onClick={onClose} aria-label={t('common.close')}><X size={20}/></button></header><div className={styles.dialogBody}>{children}</div>{footer&&<footer>{footer}</footer>}</dialog>;
}
