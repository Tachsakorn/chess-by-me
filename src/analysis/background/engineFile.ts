import type { AnalysisError } from '@/contract';

/**
 * The background's engine preparation refuses with this message when the engine file is not on
 * the device (owner, question 6: the background never downloads it). The run then fails
 * `engine-load-failed`; the background reads that as "waiting", not as a failed game.
 */
export const NOT_ON_DEVICE = 'not-on-device';

/** True for the failure of a run whose engine file was not on the device. */
export function isNotOnDevice(error: AnalysisError): boolean {
  return error.code === 'engine-load-failed' && (error.detail ?? '').endsWith(NOT_ON_DEVICE);
}
