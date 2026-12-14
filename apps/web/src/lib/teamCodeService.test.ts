import { describe, it, expect, vi, afterEach } from "vitest";
import { createTeamJoinCode, formatJoinCode, joinTeamWithCode, normalizeJoinCode } from "./teamCodeService";

afterEach(() => vi.unstubAllGlobals());

describe("team code helpers", () => {
  it("normalises and formats codes", () => {
    expect(normalizeJoinCode(" abc-234 ")).toBe("ABC234");
    expect(normalizeJoinCode("ABC23O")).toBeNull(); // letter O isn't used
    expect(normalizeJoinCode("AB")).toBeNull();
    expect(formatJoinCode("ABC234")).toBe("ABC-234");
  });

  it("posts the code with the user's token", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ teamId: "t1", teamName: "Runners", alreadyMember: false }),
    });
    vi.stubGlobal("fetch", fetchMock);
    await expect(joinTeamWithCode("tok", "ABC234")).resolves.toMatchObject({ teamName: "Runners" });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/api\/teams\/join$/);
    expect(init.headers).toMatchObject({ Authorization: "Bearer tok" });
    expect(JSON.parse(init.body as string)).toEqual({ code: "ABC234" });
  });

  it("surfaces the server's error message", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, json: async () => ({ error: "This team is full (50 members)." }) }));
    await expect(createTeamJoinCode("tok", "t1")).rejects.toThrow("This team is full");
  });

  it("explains network failures", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(joinTeamWithCode("tok", "ABC234")).rejects.toThrow(/Couldn't reach the server/);
  });
});
