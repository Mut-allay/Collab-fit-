import { beforeEach, describe, expect, it, vi } from "vitest";

const addDoc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/firebase", () => ({ db: {} }));
vi.mock("firebase/firestore", async (importOriginal) => ({
  ...(await importOriginal<typeof import("firebase/firestore")>()),
  collection: vi.fn(),
  addDoc,
}));

import { createTeam } from "./firestoreService";

describe("createTeam", () => {
  beforeEach(() => addDoc.mockReset().mockResolvedValue({ id: "t1" }));

  it("leaves out a missing description, which Firestore would reject", async () => {
    await expect(createTeam("u1", { name: "Striders", description: undefined })).resolves.toBe("t1");
    expect(addDoc.mock.calls[0]![1]).not.toHaveProperty("description");
  });

  it("keeps a description that was typed", async () => {
    await createTeam("u1", { name: "Striders", description: "Hi" });
    expect(addDoc.mock.calls[0]![1]).toMatchObject({ name: "Striders", description: "Hi", memberIds: ["u1"] });
  });
});
