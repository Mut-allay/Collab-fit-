import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Listener = { next: (snap: unknown) => void; error: (err: unknown) => void; stop: () => void };
const fs = vi.hoisted(() => ({ listeners: {} as Record<string, unknown>, update: vi.fn(), profile: { teamId: "t1" } }));
const listener = (path: string) => fs.listeners[path] as Listener;
const user = vi.hoisted(() => ({ uid: "me" }));

vi.mock("@/lib/firebase", () => ({ db: {} }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ currentUser: user }) }));
vi.mock("@/lib/firestoreService", () => ({
  onTeamInvitationsUpdate: () => () => {},
  removeTeamMember: vi.fn(),
}));
vi.mock("firebase/firestore", () => ({
  doc: (_db: unknown, ...path: string[]) => path.join("/"),
  onSnapshot: (path: string, next: unknown, error: unknown) => {
    const stop = vi.fn();
    fs.listeners[path] = { next, error, stop };
    return stop;
  },
  runTransaction: (_db: unknown, fn: (tx: unknown) => unknown) =>
    fn({ get: async () => ({ data: () => fs.profile }), update: fs.update }),
  updateDoc: vi.fn(),
}));

import { useTeam } from "./useTeam";

const snap = (id: string, data?: object) => ({ id, exists: () => !!data, data: () => data });

describe("useTeam", () => {
  beforeEach(() => {
    fs.listeners = {};
    fs.update.mockReset();
    fs.profile = { teamId: "t1" };
  });

  it("follows the team live", () => {
    const { result } = renderHook(() => useTeam());
    act(() => listener("users/me").next(snap("me", { teamId: "t1" })));
    act(() => listener("teams/t1").next(snap("t1", { memberIds: ["me", "bo"] })));
    expect(result.current.team?.memberIds).toEqual(["me", "bo"]);
    act(() => listener("teams/t1").next(snap("t1", { memberIds: ["me"] })));
    expect(result.current.team?.memberIds).toEqual(["me"]);
  });

  it("stops loading and forgets the team after being removed from it", async () => {
    const { result } = renderHook(() => useTeam());
    act(() => listener("users/me").next(snap("me", { teamId: "t1" })));
    await act(async () => listener("teams/t1").error({ code: "permission-denied" }));
    expect(result.current).toMatchObject({ team: null, isLoading: false, error: null });
    expect(fs.update).toHaveBeenCalledWith("users/me", { teamId: null });
  });

  it("keeps a team joined in the meantime", async () => {
    renderHook(() => useTeam());
    act(() => listener("users/me").next(snap("me", { teamId: "t1" })));
    fs.profile = { teamId: "t2" };
    await act(async () => listener("teams/t1").error({ code: "permission-denied" }));
    expect(fs.update).not.toHaveBeenCalled();
  });

  it("does not forget the team over a connection problem", async () => {
    const { result } = renderHook(() => useTeam());
    act(() => listener("users/me").next(snap("me", { teamId: "t1" })));
    await act(async () => listener("teams/t1").error({ code: "unavailable" }));
    expect(result.current.error).toBe("Failed to load team");
    expect(fs.update).not.toHaveBeenCalled();
  });
});
