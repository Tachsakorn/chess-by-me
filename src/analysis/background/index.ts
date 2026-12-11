// Background analysis (R4): the rules of when it runs and which game comes next.
export {
  backgroundState,
  DUTY_CYCLE,
  powerVerdict,
  restAfter,
  MAX_TRIES,
  RESUME_QUIET_MS,
  START_DELAY_MS,
  type BackgroundSignals,
  type BackgroundState,
  type Power,
} from './scheduler';
export { nextJob, workLeft, type BackgroundJob, type OrderInput } from './order';
export { isNotOnDevice, NOT_ON_DEVICE } from './engineFile';
