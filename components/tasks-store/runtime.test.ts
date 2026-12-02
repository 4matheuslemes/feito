import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { initialState } from "./reducer";
import {
  createKeyedQueue,
  createStoreRuntime,
  fetchAllPaginated,
  isDuplicateKeyError,
} from "./runtime";

describe("createKeyedQueue", () => {
  it("serializes jobs for the same key and runs different keys concurrently", async () => {
    const queue = createKeyedQueue();
    const events: string[] = [];

    let releaseFirst!: () => void;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });

    queue.enqueue("a", async () => {
      events.push("a1:start");
      await firstGate;
      events.push("a1:end");
    });
    queue.enqueue("a", async () => {
      events.push("a2:start");
      events.push("a2:end");
    });
    queue.enqueue("b", async () => {
      events.push("b1:start");
      events.push("b1:end");
    });

    await Promise.resolve();
    await Promise.resolve();
    expect(events).toEqual(["a1:start", "b1:start", "b1:end"]);

    releaseFirst();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(events).toEqual([
      "a1:start",
      "b1:start",
      "b1:end",
      "a1:end",
      "a2:start",
      "a2:end",
    ]);
  });
});

describe("fetchAllPaginated", () => {
  it("fetches pages until a partial page and deduplicates by id", async () => {
    const pages: Array<Array<{ id: string; name: string }>> = [
      [
        { id: "1", name: "old" },
        { id: "2", name: "two" },
      ],
      [
        { id: "1", name: "new" },
        { id: "3", name: "three" },
      ],
      [{ id: "4", name: "four" }],
    ];
    const ranges: Array<[number, number]> = [];

    const result = await fetchAllPaginated(
      async (from, to) => {
        ranges.push([from, to]);
        const index = from / 2;
        return { data: pages[index] ?? [], error: null };
      },
      (row) => ({ id: String(row.id), name: String(row.name) }),
      2,
    );

    expect(ranges).toEqual([
      [0, 1],
      [2, 3],
      [4, 5],
    ]);
    expect(result).toEqual([
      { id: "1", name: "new" },
      { id: "2", name: "two" },
      { id: "3", name: "three" },
      { id: "4", name: "four" },
    ]);
  });

  it("returns null when any page fails", async () => {
    const result = await fetchAllPaginated(
      async (from) =>
        from === 0
          ? { data: [{ id: "1" }, { id: "2" }], error: null }
          : { data: null, error: { message: "boom" } },
      (row) => ({ id: String(row.id) }),
      2,
    );
    expect(result).toBeNull();
  });
});

describe("createStoreRuntime", () => {
  it("reference-counts overlapping mutations and updates touchedRef", () => {
    const runtime = createStoreRuntime({
      getSupabase: () => ({}) as SupabaseClient,
      dispatch: vi.fn(),
      initialState,
      showToast: vi.fn(),
      startCorrection: vi.fn(),
      endCorrection: vi.fn(),
    });

    runtime.beginMutation(["t1"]);
    runtime.beginMutation(["t1", "t2"]);
    expect(runtime.isMutating("t1")).toBe(true);
    expect(runtime.pendingRef.current.get("t1")).toBe(2);
    expect(runtime.pendingRef.current.get("t2")).toBe(1);

    runtime.endMutation(["t1"]);
    expect(runtime.isMutating("t1")).toBe(true);
    expect(runtime.pendingRef.current.get("t1")).toBe(1);

    runtime.endMutation(["t1", "t2"]);
    expect(runtime.isMutating("t1")).toBe(false);
    expect(runtime.isMutating("t2")).toBe(false);
    expect(runtime.touchedRef.current.has("t1")).toBe(true);
    expect(runtime.touchedRef.current.has("t2")).toBe(true);
  });

  it("falls back to supabase.auth.getSession() when userId is not cached", async () => {
    const getSession = vi.fn().mockResolvedValue({
      data: { session: { user: { id: "user-42" } } },
    });
    const runtime = createStoreRuntime({
      getSupabase: () =>
        ({ auth: { getSession } }) as unknown as SupabaseClient,
      dispatch: vi.fn(),
      initialState,
      showToast: vi.fn(),
      startCorrection: vi.fn(),
      endCorrection: vi.fn(),
    });

    expect(await runtime.getUserId()).toBe("user-42");
    expect(getSession).toHaveBeenCalledTimes(1);

    runtime.setUserId("user-cached");
    expect(await runtime.getUserId()).toBe("user-cached");
    expect(getSession).toHaveBeenCalledTimes(1);
  });
});

describe("isDuplicateKeyError", () => {
  it("detects PostgreSQL unique violation code 23505", () => {
    expect(isDuplicateKeyError({ code: "23505" })).toBe(true);
    expect(isDuplicateKeyError({ code: "23503" })).toBe(false);
    expect(isDuplicateKeyError(null)).toBe(false);
  });
});
