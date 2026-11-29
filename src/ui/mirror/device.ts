import { isPhoneOrTablet } from './analysePlan';

/** Whether this device is a phone or a tablet, from what the browser reports. */
export function deviceIsPhoneOrTablet(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { userAgentData?: { mobile?: boolean } };
  return isPhoneOrTablet({
    mobile: nav.userAgentData?.mobile,
    touch: nav.maxTouchPoints > 0,
    finePointer: typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches,
  });
}
