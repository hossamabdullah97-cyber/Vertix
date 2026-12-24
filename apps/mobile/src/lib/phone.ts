import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

/**
 * What the phone itself can do with a lead or a card. Builds made before one
 * of these was added get the same code by update, and go without it: each is
 * loaded only where it is there, since loading it is what fails.
 */

export const hasCamera = Platform.OS !== 'web' && !!requireOptionalNativeModule('ExpoCamera');
export const canSaveContacts = Platform.OS !== 'web' && !!requireOptionalNativeModule('ExpoContactsNext');

export interface Person {
  name?: string | null;
  company?: string | null;
  title?: string | null;
  phone?: string | null;
  email?: string | null;
}

/** The phone's own "new contact" page, filled in: the person saves it there, so it needs no permission. */
export async function saveContact(p: Person): Promise<boolean> {
  const { Contact } = require('expo-contacts') as typeof import('expo-contacts');
  const [first, ...rest] = (p.name ?? '').trim().split(/\s+/);
  return Contact.presentCreateForm({
    givenName: first || undefined,
    familyName: rest.join(' ') || undefined,
    company: p.company || undefined,
    jobTitle: p.title || undefined,
    phones: p.phone ? [{ label: 'mobile', number: p.phone }] : undefined,
    emails: p.email ? [{ label: 'work', address: p.email }] : undefined,
  });
}
