import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/firebase", () => ({ db: {} }));

import {
  StepDetector,
  addFix,
  formatClock,
  formatPace,
  segments,
  thinTrail,
  type RunPoint,
} from "@/lib/runMath";

const at = (metresNorth: number, seconds: number, accuracy = 8) => ({
  lat: metresNorth / 111_195,
  lng: 0,
  accuracy,
  t: seconds * 1000,
});

describe("GPS trail", () => {
  it("adds up real movement and ignores standing still, bad fixes and jumps", () => {
    const points: RunPoint[] = [];
    let metres = 0;
    const feed = (fix: ReturnType<typeof at>) => {
      const added = addFix(points, fix, false);
      if (added) {
        points.push(added.point);
        metres += added.metres;
      }
      return Boolean(added);
    };
    expect(feed(at(0, 0))).toBe(true);
    expect(feed(at(2, 1))).toBe(false); // wobble
    expect(feed(at(20, 5, 80))).toBe(false); // poor accuracy
    expect(feed(at(500, 6))).toBe(false); // jump
    expect(feed(at(30, 10))).toBe(true);
    expect(feed(at(60, 20))).toBe(true);
    expect(metres).toBeCloseTo(60, 0);
  });

  it("doesn't count distance covered while paused", () => {
    const start: RunPoint[] = [{ lat: 0, lng: 0, t: 0 }];
    const added = addFix(start, at(900, 60), true);
    expect(added).toMatchObject({ metres: 0, point: { gap: true } });
    expect(segments([...start, added!.point])).toHaveLength(2);
  });

  it("thins a long trail but keeps its ends and corner", () => {
    const line: RunPoint[] = [];
    for (let i = 0; i <= 1000; i++) line.push({ lat: i / 1e5, lng: 0, t: i });
    for (let i = 1; i <= 1000; i++) line.push({ lat: 0.01, lng: i / 1e5, t: 1000 + i });
    const thin = thinTrail(line);
    expect(thin.length).toBeLessThanOrEqual(500);
    expect(thin[0]).toEqual(line[0]);
    expect(thin[thin.length - 1]).toEqual(line[line.length - 1]);
    expect(thin.some((p) => p.lat === 0.01 && p.lng === 0)).toBe(true);
  });
});

describe("step detector", () => {
  const run = (force: (ms: number) => number, seconds: number) => {
    const d = new StepDetector();
    let steps = 0;
    for (let ms = 0; ms < seconds * 1000; ms += 17) steps += d.push(force(ms), ms);
    return steps;
  };

  it("counts a steady walk to within a few steps", () => {
    // 1.8 steps a second for 60 seconds = 108
    const steps = run((ms) => 9.81 + 3 * Math.sin((ms / 1000) * 1.8 * 2 * Math.PI), 60);
    expect(Math.abs(steps - 108)).toBeLessThanOrEqual(4);
  });

  it("counts nothing while still, or for one knock", () => {
    expect(run(() => 9.81, 20)).toBe(0);
    expect(run((ms) => (ms > 5000 && ms < 5150 ? 20 : 9.81), 20)).toBe(0);
  });
});

it("formats time and pace", () => {
  expect(formatClock(65_000)).toBe("1:05");
  expect(formatClock(3_723_000)).toBe("1:02:03");
  expect(formatPace(30 * 60_000, 5000)).toBe("6:00");
  expect(formatPace(10_000, 5)).toBe("–");
});
