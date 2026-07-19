/**
 * DB-11 — pure helpers of the camera sight hook.
 *
 * The hook itself (getUserMedia acquisition, visibilitychange re-acquire) is
 * covered by e2e/camera.spec.ts in a real browser; there is no React test
 * renderer in this repo (no-new-deps rule), matching how useDeviceOrientation
 * is covered. These tests pin the two pure decisions the hook exports:
 * how a getUserMedia failure maps to a fallback status, and what counts as a
 * live stream for the standalone-PWA re-acquire mitigation.
 */
import { describe, expect, it } from 'vitest';
import { classifyCameraError, isStreamLive } from '../src/hooks/useCamera';

const domErr = (name: string) => new DOMException('boom', name);

describe('classifyCameraError (DB-11 — denial degrades gracefully)', () => {
  it('maps permission refusal to denied', () => {
    expect(classifyCameraError(domErr('NotAllowedError'))).toBe('denied');
  });

  it('maps missing/unusable hardware to unsupported', () => {
    expect(classifyCameraError(domErr('NotFoundError'))).toBe('unsupported');
    expect(classifyCameraError(domErr('NotSupportedError'))).toBe('unsupported');
    expect(classifyCameraError(domErr('OverconstrainedError'))).toBe('unsupported');
  });

  it('maps unknown failures to denied (never a crash, never a phantom camera)', () => {
    expect(classifyCameraError(domErr('AbortError'))).toBe('denied');
    expect(classifyCameraError(new Error('weird'))).toBe('denied');
    expect(classifyCameraError(undefined)).toBe('denied');
    expect(classifyCameraError('string reject')).toBe('denied');
  });
});

describe('isStreamLive (DB-11 — WebKit 252465 dead-stream detection)', () => {
  const fakeStream = (states: MediaStreamTrackState[]): MediaStream =>
    ({
      getVideoTracks: () => states.map((readyState) => ({ readyState }) as MediaStreamTrack),
    }) as unknown as MediaStream;

  it('null stream is not live', () => {
    expect(isStreamLive(null)).toBe(false);
  });

  it('a stream with no video tracks is not live', () => {
    expect(isStreamLive(fakeStream([]))).toBe(false);
  });

  it('all-ended tracks (the PWA relaunch corpse) is not live', () => {
    expect(isStreamLive(fakeStream(['ended', 'ended']))).toBe(false);
  });

  it('any live video track counts as live', () => {
    expect(isStreamLive(fakeStream(['ended', 'live']))).toBe(true);
    expect(isStreamLive(fakeStream(['live']))).toBe(true);
  });
});
