import { describe, expect, it } from "vitest";
import { decideHardStop, STORAGE_STOP_BYTES } from "@/lib/hard-stop-rules";

const now = new Date("2026-12-27T12:00:00Z");
const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 60 * 60 * 1000);
const reading = (value: number, hours = 0) => ({ value, checkedAt: hoursAgo(hours) });
const low = reading(1);

describe("decideHardStop", () => {
  it("lets work go ahead below both limits", () => {
    expect(decideHardStop(reading(79.9), reading(STORAGE_STOP_BYTES - 1), now)).toBeNull();
  });

  it("stops at 80% of Cloudinary's credits", () => {
    expect(decideHardStop(reading(80), low, now)).toBe("cloudinary");
  });

  it("stops at 450 MB of storage", () => {
    expect(decideHardStop(low, reading(STORAGE_STOP_BYTES), now)).toBe("storage");
  });

  it("stops when a reading is missing or over a day old", () => {
    expect(decideHardStop(undefined, low, now)).toBe("unknown");
    expect(decideHardStop(low, {}, now)).toBe("unknown");
    expect(decideHardStop(reading(1, 25), low, now)).toBe("unknown");
    expect(decideHardStop(reading(1, 23), low, now)).toBeNull();
  });

  it("names the limit that was reached, even if the other reading is missing", () => {
    expect(decideHardStop(reading(95), undefined, now)).toBe("cloudinary");
  });
});
