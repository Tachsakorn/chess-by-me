import { describe, expect, it } from 'vitest';
import type { Power } from '@/analysis/background';
import { watchPower, type PowerNavigator } from './devicePower';

/**
 * R4 Task 8 (owner, 2026-12-09, decision 5 (a)): on Chromium, run while charging or at 50% and
 * above; never below 20%; never with Data Saver on. Fake navigators stand in for the browser's.
 */
class FakeTarget {
  private readonly listeners = new Map<string, Set<() => void>>();
  addEventListener(type: string, listener: () => void): void {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(listener);
  }
  removeEventListener(type: string, listener: () => void): void {
    this.listeners.get(type)?.delete(listener);
  }
  fire(type: string): void {
    for (const listener of this.listeners.get(type) ?? []) listener();
  }
  count(): number {
    let total = 0;
    for (const set of this.listeners.values()) total += set.size;
    return total;
  }
}

class FakeBattery extends FakeTarget {
  constructor(
    public level: number,
    public charging: boolean,
  ) {
    super();
  }
  setLevel(level: number): void {
    this.level = level;
    this.fire('levelchange');
  }
  setCharging(charging: boolean): void {
    this.charging = charging;
    this.fire('chargingchange');
  }
}

class FakeConnection extends FakeTarget {
  constructor(public saveData: boolean) {
    super();
  }
  setSaveData(saveData: boolean): void {
    this.saveData = saveData;
    this.fire('change');
  }
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

async function watch(nav: PowerNavigator) {
  const heard: Power[] = [];
  const stop = watchPower((power) => heard.push(power), nav);
  await flush();
  return { heard, stop };
}

describe('watchPower', () => {
  it('stops below 20%, even while charging', async () => {
    const battery = new FakeBattery(0.15, false);
    const { heard } = await watch({ getBattery: async () => battery });
    expect(heard).toEqual(['low']);
    battery.setCharging(true);
    expect(heard).toEqual(['low']);
  });

  it('runs while charging from 20%', async () => {
    const { heard } = await watch({ getBattery: async () => new FakeBattery(0.3, true) });
    expect(heard).toEqual(['ok']);
  });

  it('on battery, runs again once the level reaches 50%', async () => {
    const battery = new FakeBattery(0.45, false);
    const { heard } = await watch({ getBattery: async () => battery });
    expect(heard).toEqual(['low']);
    battery.setLevel(0.5);
    expect(heard).toEqual(['low', 'ok']);
  });

  it('stops at once when the level drops below 50% on battery', async () => {
    const battery = new FakeBattery(0.55, false);
    const { heard } = await watch({ getBattery: async () => battery });
    battery.setLevel(0.45);
    expect(heard).toEqual(['ok', 'low']);
  });

  it('tells only changes of the verdict', async () => {
    const battery = new FakeBattery(0.9, false);
    const { heard } = await watch({ getBattery: async () => battery });
    battery.setLevel(0.8);
    battery.setCharging(true);
    expect(heard).toEqual(['ok']);
  });

  it('stops while Data Saver is on, and runs again when it is turned off', async () => {
    const connection = new FakeConnection(true);
    const { heard } = await watch({
      getBattery: async () => new FakeBattery(1, true),
      connection,
    });
    expect(heard).toEqual(['save-data']);
    connection.setSaveData(false);
    expect(heard).toEqual(['save-data', 'ok']);
  });

  it('is ok once where the browser tells nothing (Safari, Firefox)', async () => {
    const { heard } = await watch({});
    expect(heard).toEqual(['ok']);
  });

  it('is ok when the battery cannot be read', async () => {
    const { heard } = await watch({ getBattery: () => Promise.reject(new Error('denied')) });
    expect(heard).toEqual(['ok']);
  });

  it('still follows Data Saver where the battery is not told', async () => {
    const connection = new FakeConnection(false);
    const { heard } = await watch({ connection });
    connection.setSaveData(true);
    expect(heard).toEqual(['ok', 'save-data']);
  });

  it('removes every listener when stopped', async () => {
    const battery = new FakeBattery(0.9, false);
    const connection = new FakeConnection(false);
    const { heard, stop } = await watch({ getBattery: async () => battery, connection });
    expect(battery.count() + connection.count()).toBeGreaterThan(0);
    stop();
    expect(battery.count() + connection.count()).toBe(0);
    battery.setLevel(0.1);
    expect(heard).toEqual(['ok']);
  });

  it('adds nothing when stopped before the battery answers', async () => {
    const battery = new FakeBattery(0.9, false);
    const heard: Power[] = [];
    const stop = watchPower((power) => heard.push(power), { getBattery: async () => battery });
    stop();
    await flush();
    expect(battery.count()).toBe(0);
    expect(heard).toEqual([]);
  });
});
