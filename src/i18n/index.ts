import { en, type Messages } from './messages/en';

/** The app is English only (owner, 2026-11-27): every piece of UI text lives in messages/en.ts. */
export function getMessages(): Messages {
  return en;
}

export type { Messages };
