import { getMessages, type Messages } from '@/i18n';

/**
 * The UI text. The app is English only (owner, 2026-11-27), so there is no language to choose and
 * nothing to keep in React state. Components still take their wording from here and never hold
 * any of their own.
 */
export function useMessages(): Messages {
  return getMessages();
}
