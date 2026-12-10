export interface Client {
  id: string;
  name: string;
  website: string;
  phoneCode: string;
  phone: string;
  phoneCode2: string;
  phone2: string;
  email: string;
  email2: string;
  country: string;
  state: string;
  city: string;
  gst: string;
  cin: string;
  address: string;
  /** Media id of the logo used on white pages (contact page). */
  logoId: string;
  /** Media id of the logo used on dark photos (cover page). */
  whiteLogoId: string;
  createdAt: string;
  updatedAt: string;
}

export type ClientDraft = Omit<Client, 'id' | 'createdAt' | 'updatedAt'> & { id?: string };

export type ClientField = keyof Omit<Client, 'id' | 'createdAt' | 'updatedAt'>;
