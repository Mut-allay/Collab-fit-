import { beforeEach, expect, it, vi } from "vitest";
import { loadPage } from "./loadPage";

const missing = () => Promise.reject(new Error("missing file"));
beforeEach(() => sessionStorage.clear());

it("reloads once when a page's file is gone, then gives up", async () => {
  const reload = vi.fn();
  void loadPage(missing, reload);
  await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
  await expect(loadPage(missing, reload)).rejects.toThrow("missing file");
  expect(reload).toHaveBeenCalledTimes(1);
});

it("doesn't reload while offline", async () => {
  const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  const reload = vi.fn();
  await expect(loadPage(missing, reload)).rejects.toThrow("missing file");
  expect(reload).not.toHaveBeenCalled();
  online.mockRestore();
});
