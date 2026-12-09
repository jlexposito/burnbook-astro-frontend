import { describe, expect, it } from "vitest";

import { parseTextScale, stepTextScale, TEXT_SCALES } from "@utils/textScale";

describe("parseTextScale", () => {
  it("accepts the listed scales", () => {
    expect(parseTextScale("1.25")).toBe(1.25);
    expect(parseTextScale("0.875")).toBe(0.875);
  });

  it("falls back to 1 for anything else", () => {
    for (const value of [null, undefined, "", "abc", "3", "1.1", "-1"]) {
      expect(parseTextScale(value)).toBe(1);
    }
  });
});

describe("stepTextScale", () => {
  it("moves one step up or down", () => {
    expect(stepTextScale(1, 1)).toBe(1.125);
    expect(stepTextScale(1, -1)).toBe(0.875);
    expect(stepTextScale(1.25, 1)).toBe(1.5);
  });

  it("stays within the list", () => {
    const max = TEXT_SCALES[TEXT_SCALES.length - 1];
    expect(stepTextScale(max, 1)).toBe(max);
    expect(stepTextScale(TEXT_SCALES[0], -1)).toBe(TEXT_SCALES[0]);
  });

  it("starts from 1 for an unknown scale", () => {
    expect(stepTextScale(7, 1)).toBe(1.125);
  });
});
