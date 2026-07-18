/**
 * Sighting "viewfinder" panel (design SPEC §9, DB-8 visual reconciliation;
 * live-camera mode added by DB-11).
 *
 * TWO truthful states, labels flip with the actual mode (DB-11 labeling rules):
 *  - No stream → a STYLED sighting illustration — not real AR and not a live
 *    camera — exactly the shipped DB-8 panel.
 *  - Stream → the raw camera image behind the same geometry-only reticle. The
 *    camera is a plain viewfinder: per the DB-11 §4 closed whitelist the ONLY
 *    things drawn over the feed are the reticle/dimension geometry (never
 *    scene-driven), the real computed height, and the mode label. Nothing is
 *    detected, analyzed, stored, or transmitted — the <video> gets the stream
 *    verbatim and no frame is ever read back.
 *
 * It deliberately does NOT render DBH or lean: those aren't measured on this
 * screen (they're Plan inputs), and inventing numbers in a safety tool is
 * exactly what we avoid. Presentational apart from binding the stream to the
 * <video> element; camera acquisition lives in `hooks/useCamera`.
 */
import { useEffect, useRef } from 'react';

interface SightPanelProps {
  /** Formatted height to show in the dimension callout (e.g. "21.4 m"), or null before a reading. */
  heightLabel: string | null;
  /**
   * Formatted error band (e.g. "± 1.1 m") rendered under the height so the
   * callout always keeps its estimate framing (auditor P1, DB-11 §4) — a bare
   * height over a live camera image would read as instrument-grade.
   */
  bandLabel?: string | null;
  /** Live camera stream to show behind the reticle, or null/omitted for the illustration. */
  stream?: MediaStream | null;
}

export function SightPanel({ heightLabel, bandLabel = null, stream = null }: SightPanelProps) {
  const live = heightLabel !== null;
  const cameraOn = stream !== null;
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Bind the stream to the video element. Display-only: nothing reads frames back.
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  return (
    <>
      <figure
        className={cameraOn ? 'sight-panel sight-panel-camera' : 'sight-panel'}
        aria-label={
          cameraOn
            ? 'Sighting viewfinder (live camera — nothing is detected, analyzed, or stored)'
            : 'Sighting viewfinder (illustration, not a live camera)'
        }
      >
        {cameraOn && (
          // muted+playsInline are required for inline autoplay on iOS.
          <video ref={videoRef} autoPlay playsInline muted aria-hidden="true" />
        )}
        <svg viewBox="0 0 300 296" role="img" aria-hidden="true">
          {!cameraOn && (
            <>
              <defs>
                <linearGradient id="sp-sky" x1="0" y1="0" x2="0" y2="296" gradientUnits="userSpaceOnUse">
                  <stop offset="0" stopColor="var(--diagram-fill)" />
                  <stop offset="1" stopColor="var(--bg)" />
                </linearGradient>
              </defs>
              <rect width="300" height="296" fill="url(#sp-sky)" />
              {/* ground line */}
              <rect x="0" y="246" width="300" height="50" fill="var(--bg)" />
              <line x1="0" y1="246" x2="300" y2="246" stroke="var(--diagram-stroke)" strokeWidth="1" opacity=".55" />
              {/* tree silhouette (illustration only — with the camera on, the real tree is the picture) */}
              <polygon points="168,246 180,246 188,150 178,150" fill="#2A2114" />
              <ellipse cx="180" cy="118" rx="56" ry="66" fill="#1E2F27" />
              <ellipse cx="160" cy="98" rx="34" ry="46" fill="#26392F" />
              <ellipse cx="192" cy="92" rx="26" ry="36" fill="#22342B" />
            </>
          )}
          {/* height dimension — fixed geometry, driven by the computed reading only,
              never by scene content. Solid when we have a real reading, dashed/idle otherwise */}
          <line x1="48" y1="52" x2="178" y2="52" stroke="var(--diagram-stroke)" strokeWidth="1" strokeDasharray="3 4" opacity=".7" />
          <line
            x1="52" y1="52" x2="52" y2="246"
            stroke={live ? 'var(--accent)' : 'var(--diagram-stroke)'}
            strokeWidth="2"
            strokeDasharray={live ? undefined : '4 5'}
          />
          <line x1="44" y1="52" x2="60" y2="52" stroke={live ? 'var(--accent)' : 'var(--diagram-stroke)'} strokeWidth="2" />
          <line x1="44" y1="246" x2="60" y2="246" stroke={live ? 'var(--accent)' : 'var(--diagram-stroke)'} strokeWidth="2" />
          {live && (
            <>
              <rect x="14" y="128" width="76" height="42" rx="7" fill="var(--accent)" />
              <text
                x="52" y="145" textAnchor="middle"
                fontFamily="var(--font-mono)" fontWeight="600" fontSize="13" fill="var(--accent-fg)"
              >
                {heightLabel}
              </text>
              {bandLabel !== null && (
                <text
                  x="52" y="161" textAnchor="middle"
                  fontFamily="var(--font-mono)" fontWeight="500" fontSize="10" fill="var(--accent-fg)"
                >
                  {bandLabel}
                </text>
              )}
            </>
          )}
          {/* reticle corners */}
          <g stroke="var(--fg)" strokeOpacity=".3" strokeWidth="2" fill="none" strokeLinecap="round">
            <path d="M14 30 v-12 h12" />
            <path d="M286 30 v-12 h-12" />
            <path d="M14 266 v12 h12" />
            <path d="M286 266 v12 h-12" />
          </g>
        </svg>
        <span className="sight-mode-chip">{cameraOn ? 'LIVE CAMERA' : 'ILLUSTRATION'}</span>
        <figcaption className="sight-chip">
          <span className="sight-chip-dot" aria-hidden="true" />
          {live ? 'HEIGHT CAPTURED' : 'LINE UP THE SIGHT'}
        </figcaption>
      </figure>
      {cameraOn && (
        <p className="sight-policy-note">
          Camera image only — nothing is detected, analyzed, or stored.
        </p>
      )}
    </>
  );
}
