import { powerVerdict, type Power } from '@/analysis/background';

/**
 * The battery and Data Saver, where the browser tells them (R4 Task 8, owner's decision 5 (a)):
 * Chromium's `navigator.getBattery()` and `navigator.connection.saveData`. Safari and Firefox tell
 * neither: the verdict is then 'ok', and the iPad battery gate stands in for the rule.
 */

/** The parts of the browser's objects this reads (the battery API is not in TypeScript's DOM). */
interface Events {
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
}
interface BatteryLike extends Events {
  level: number;
  charging: boolean;
}
interface ConnectionLike extends Partial<Events> {
  saveData?: boolean;
}
export interface PowerNavigator {
  getBattery?: () => Promise<BatteryLike>;
  connection?: ConnectionLike;
}

/**
 * Calls `listener` with the power verdict once it is known, then each time it changes. Returns
 * the function that stops listening.
 */
export function watchPower(
  listener: (power: Power) => void,
  nav: PowerNavigator = navigator as unknown as PowerNavigator,
): () => void {
  let stopped = false;
  let battery: BatteryLike | null = null;
  let told: Power | null = null;
  const connection = nav.connection;

  const tell = () => {
    if (stopped) return;
    const verdict = powerVerdict(
      battery && { level: battery.level, charging: battery.charging },
      connection?.saveData === true,
    );
    if (verdict === told) return;
    told = verdict;
    listener(verdict);
  };

  connection?.addEventListener?.('change', tell);
  const getBattery = nav.getBattery?.bind(nav);
  if (getBattery) {
    getBattery()
      .then((answer) => {
        if (stopped) return;
        battery = answer;
        answer.addEventListener('levelchange', tell);
        answer.addEventListener('chargingchange', tell);
      })
      .catch(() => {
        // Not allowed or not there: the battery is not known.
      })
      .finally(tell);
  } else {
    tell();
  }

  return () => {
    stopped = true;
    connection?.removeEventListener?.('change', tell);
    battery?.removeEventListener('levelchange', tell);
    battery?.removeEventListener('chargingchange', tell);
  };
}
