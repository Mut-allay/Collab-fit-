import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/firebase", () => ({ db: {} }));

import {
  distanceToPathMeters,
  formatDistance,
  haversineMeters,
  pathLengthMeters,
  timeAgo,
  validateTrail,
} from "@/lib/mapService";

describe("map geometry", () => {
  it("measures one degree of latitude as about 111 km", () => {
    const d = haversineMeters({ lat: 0, lng: 0 }, { lat: 1, lng: 0 });
    expect(d).toBeGreaterThan(111_000);
    expect(d).toBeLessThan(111_400);
  });

  it("adds up a path segment by segment", () => {
    const a = { lat: 0, lng: 0 };
    const b = { lat: 0, lng: 0.01 };
    const c = { lat: 0.01, lng: 0.01 };
    expect(pathLengthMeters([a, b, c])).toBeCloseTo(haversineMeters(a, b) + haversineMeters(b, c), 5);
    expect(pathLengthMeters([a])).toBe(0);
  });

  it("finds the closest point of a path", () => {
    const path = [
      { lat: 0, lng: 0 },
      { lat: 0, lng: 1 },
    ];
    expect(distanceToPathMeters({ lat: 0, lng: 1 }, path)).toBe(0);
  });

  it("formats distances", () => {
    expect(formatDistance(420.4)).toBe("420 m");
    expect(formatDistance(5230)).toBe("5.2 km");
    expect(formatDistance(21_097)).toBe("21 km");
  });

  it("describes how long ago something happened", () => {
    const now = new Date("2026-12-14T12:00:00Z");
    expect(timeAgo(undefined, now)).toBe("just now");
    expect(timeAgo(new Date("2026-12-14T11:30:00Z"), now)).toBe("30m ago");
    expect(timeAgo(new Date("2026-12-14T09:00:00Z"), now)).toBe("3h ago");
    expect(timeAgo(new Date("2026-12-11T12:00:00Z"), now)).toBe("3d ago");
  });
});

describe("validateTrail", () => {
  const points = [
    { lat: -15.4, lng: 28.3 },
    { lat: -15.41, lng: 28.31 },
  ];

  it("accepts a named trail with two points", () => {
    expect(validateTrail({ name: "Riverside", points, safe: true })).toBeNull();
  });

  it("needs a name", () => {
    expect(validateTrail({ name: "  ", points, safe: true })).toMatch(/name/);
  });

  it("needs at least two points", () => {
    expect(validateTrail({ name: "X", points: points.slice(0, 1), safe: false })).toMatch(/two points/);
  });

  it("rejects long names and notes", () => {
    expect(validateTrail({ name: "x".repeat(61), points, safe: false })).toMatch(/60/);
    expect(validateTrail({ name: "X", notes: "x".repeat(281), points, safe: false })).toMatch(/280/);
  });

  it("rejects trails over 200 km", () => {
    const far = [
      { lat: 0, lng: 0 },
      { lat: 3, lng: 0 },
    ];
    expect(validateTrail({ name: "X", points: far, safe: false })).toMatch(/200 km/);
  });
});
