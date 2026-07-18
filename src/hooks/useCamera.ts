/**
 * useCamera — a live camera stream for the Measure sighting viewfinder (DB-11).
 *
 * Side-effect boundary: this is the one place the UI touches the camera, the
 * camera twin of `useDeviceOrientation`. The stream is DISPLAY-ONLY by policy
 * (DB-11 §4 closed whitelist): no frame is ever read, analyzed, stored, or
 * transmitted — the hook hands the raw MediaStream to a <video> element and
 * nothing else. It does NO math and no detection of any kind.
 *
 * Permission model:
 *  - Web + WKWebView expose `navigator.mediaDevices.getUserMedia`; calling it
 *    from a user gesture triggers the browser/OS camera prompt (in the native
 *    Capacitor shell, a single persisted TCC prompt via NSCameraUsageDescription).
 *  - Denied or no camera → we report 'denied' / 'unsupported' so the screen
 *    falls back to the illustration sight; measurement is unaffected either way.
 *  - iOS home-screen PWAs can hand back a dead stream after a relaunch
 *    (WebKit 252465) — on visibilitychange we check track liveness and
 *    re-acquire, which is the documented mitigation.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

export type CameraStatus =
  | 'idle' // supported, camera off (also after stop())
  | 'unsupported' // no getUserMedia / no camera on this device → illustration only
  | 'starting' // getUserMedia in flight
  | 'denied' // permission refused or hardware error → illustration only
  | 'active'; // stream live behind the reticle

export interface CameraState {
  status: CameraStatus;
  /** The live stream while `status === 'active'`, else null. Display-only. */
  stream: MediaStream | null;
  /** Call from a user gesture (tap) to request the camera and start the preview. */
  start: () => Promise<void>;
  /** Stop the preview and release the camera. */
  stop: () => void;
}

/**
 * Map a getUserMedia rejection to a status. Pure; exported for unit tests.
 * Missing/blocked hardware reads as 'unsupported' (nothing to grant); every
 * other failure — including permission refusal — reads as 'denied'.
 */
export function classifyCameraError(err: unknown): 'denied' | 'unsupported' {
  if (err instanceof DOMException) {
    if (
      err.name === 'NotFoundError' ||
      err.name === 'NotSupportedError' ||
      err.name === 'OverconstrainedError'
    ) {
      return 'unsupported';
    }
  }
  return 'denied';
}

/** True when the stream has at least one live video track. Pure; exported for unit tests. */
export function isStreamLive(stream: MediaStream | null): boolean {
  return stream !== null && stream.getVideoTracks().some((t) => t.readyState === 'live');
}

export function useCamera(): CameraState {
  const supported =
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function';

  const [status, setStatus] = useState<CameraStatus>(supported ? 'idle' : 'unsupported');
  const [stream, setStream] = useState<MediaStream | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const releaseTracks = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  const start = useCallback(async () => {
    if (!supported) {
      setStatus('unsupported');
      return;
    }
    setStatus('starting');
    try {
      // Rear camera; video only — audio is never requested (DB-11 §2).
      const next = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      releaseTracks(); // a re-acquire replaces any stale stream
      streamRef.current = next;
      // OS-level interruption (call, camera claimed elsewhere): fall back to
      // 'idle' so the illustration returns; the user can re-start any time.
      next.getVideoTracks().forEach((t) => {
        t.onended = () => {
          if (streamRef.current === next) {
            releaseTracks();
            setStream(null);
            setStatus('idle');
          }
        };
      });
      setStream(next);
      setStatus('active');
    } catch (err) {
      releaseTracks();
      setStream(null);
      setStatus(classifyCameraError(err));
    }
  }, [supported]);

  const stop = useCallback(() => {
    releaseTracks();
    setStream(null);
    setStatus((s) => (s === 'unsupported' ? s : 'idle'));
  }, []);

  // iOS standalone-PWA mitigation (WebKit 252465): a backgrounded/relaunched
  // page can keep a stream whose tracks are dead. When we come back to the
  // foreground with a supposedly-active but lifeless stream, re-acquire.
  useEffect(() => {
    const onVisible = () => {
      if (
        document.visibilityState === 'visible' &&
        streamRef.current !== null &&
        !isStreamLive(streamRef.current)
      ) {
        void start();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [start]);

  // On unmount, always release the camera — never leak a live capture.
  useEffect(() => releaseTracks, []);

  return { status, stream, start, stop };
}
