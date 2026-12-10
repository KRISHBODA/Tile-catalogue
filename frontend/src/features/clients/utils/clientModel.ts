import type { Client, ClientDraft, ClientField } from '../types';

export const emptyClientDraft = (): ClientDraft => ({
  name: '',
  website: '',
  phoneCode: '+91',
  phone: '',
  phoneCode2: '+91',
  phone2: '',
  email: '',
  email2: '',
  country: '',
  state: '',
  city: '',
  gst: '',
  cin: '',
  address: '',
  logoId: '',
  whiteLogoId: '',
});

export const phoneCodes = ['+91', '+1', '+44', '+971', '+61', '+65', '+966', '+27', '+49', '+86'];
export const logoTypes = ['image/png', 'image/jpeg', 'image/webp'];
export const maxLogoBytes = 5 * 1024 * 1024;

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phonePattern = /^[0-9 ()-]{6,15}$/;
const websitePattern = /^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(\/\S*)?$/i;
const gstPattern = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const cinPattern = /^[LUlu][0-9]{5}[A-Za-z]{2}[0-9]{4}[A-Za-z]{3}[0-9]{6}$/;

export type ClientErrors = Partial<Record<ClientField, string>>;

/** Returns message keys (under `clients.errors.`) for each invalid field. */
export function validateClient(draft: ClientDraft, others: Client[]): ClientErrors {
  const errors: ClientErrors = {};
  const name = draft.name.trim();
  // Every field is optional. A name is only checked for duplicates when one is typed.
  if (name && others.some((client) => client.id !== draft.id && client.name.trim().toLowerCase() === name.toLowerCase())) errors.name = 'nameExists';
  if (draft.website.trim() && !websitePattern.test(draft.website.trim())) errors.website = 'websiteInvalid';
  if (draft.phone.trim() && !phonePattern.test(draft.phone.trim())) errors.phone = 'phoneInvalid';
  if (draft.phone2.trim() && !phonePattern.test(draft.phone2.trim())) errors.phone2 = 'phoneInvalid';
  if (draft.email.trim() && !emailPattern.test(draft.email.trim())) errors.email = 'emailInvalid';
  if (draft.email2.trim() && !emailPattern.test(draft.email2.trim())) errors.email2 = 'emailInvalid';
  if (draft.gst.trim() && !gstPattern.test(draft.gst.trim().toUpperCase())) errors.gst = 'gstInvalid';
  if (draft.cin.trim() && !cinPattern.test(draft.cin.trim())) errors.cin = 'cinInvalid';
  return errors;
}

export function cleanClient(draft: ClientDraft): ClientDraft {
  const trimmed = Object.fromEntries(Object.entries(draft).map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value])) as ClientDraft;
  return { ...trimmed, gst: trimmed.gst.toUpperCase(), cin: trimmed.cin.toUpperCase() };
}

/** True when nothing but the default country codes has been filled in. */
export const isEmptyClient = (draft: ClientDraft) =>
  Object.entries(draft).every(([key, value]) => key === 'id' || key === 'phoneCode' || key === 'phoneCode2' || !String(value ?? '').trim());

export const clientMobile = (client: Client) => (client.phone ? `${client.phoneCode} ${client.phone}` : '');
