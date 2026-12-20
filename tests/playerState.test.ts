import test from "node:test";
import assert from "node:assert/strict";
import { samePlayerState } from "../src/playerState.ts";
import type { PlayerState } from "../src/types.ts";

const base: PlayerState = {
  queue: [
    { id: 1, title: "One" },
    { id: 2, title: "Two" },
  ],
  index: 0,
  playing: true,
  loading: false,
  positionMs: 1200,
  durationMs: 240000,
  shuffle: false,
  repeat: 0,
  speed: 1,
};

test("unchanged native player snapshots do not notify listeners", () => {
  assert.equal(samePlayerState(base, { ...base, queue: [...base.queue] }), true);
});

test("position, playback flags and queue changes are detected", () => {
  assert.equal(
    samePlayerState(base, { ...base, positionMs: base.positionMs + 250 }),
    false,
  );
  assert.equal(samePlayerState(base, { ...base, playing: false }), false);
  assert.equal(
    samePlayerState(base, {
      ...base,
      queue: [base.queue[0], { id: 3, title: "Three" }],
    }),
    false,
  );
  assert.equal(
    samePlayerState(base, { ...base, error: "offline", radioLoading: true }),
    false,
  );
});
