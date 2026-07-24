import { describe, it, expect, vi } from "vitest";
import { createScanRunner } from "./scan-runner.js";

describe("createScanRunner", () => {
  it("runs the function when idle and reports 'ran'", async () => {
    const runner = createScanRunner();
    const fn = vi.fn().mockResolvedValue(undefined);

    const outcome = await runner.runIfIdle(fn);

    expect(outcome).toBe("ran");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("reports 'busy' and does NOT start a second run while one is in progress", async () => {
    const runner = createScanRunner();
    let release!: () => void;
    const inFlight = new Promise<void>((resolve) => { release = resolve; });
    const fn = vi.fn().mockReturnValue(inFlight);

    const first = runner.runIfIdle(fn);            // acquires the lock, stays pending
    const second = await runner.runIfIdle(fn);     // lock held → busy

    expect(second).toBe("busy");
    expect(fn).toHaveBeenCalledTimes(1);

    release();
    expect(await first).toBe("ran");
  });

  it("releases the lock after the run resolves so the next run proceeds", async () => {
    const runner = createScanRunner();
    const fn = vi.fn().mockResolvedValue(undefined);

    await runner.runIfIdle(fn);
    const second = await runner.runIfIdle(fn);

    expect(second).toBe("ran");
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("releases the lock even when the run throws", async () => {
    const runner = createScanRunner();
    const boom = vi.fn().mockRejectedValue(new Error("boom"));

    await expect(runner.runIfIdle(boom)).rejects.toThrow("boom");

    const ok = vi.fn().mockResolvedValue(undefined);
    expect(await runner.runIfIdle(ok)).toBe("ran"); // lock was released despite the throw
  });
});
