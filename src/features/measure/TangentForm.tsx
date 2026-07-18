/**
 * Tangent (clinometer) measurement form (HANDOFF §2.1 A).
 *
 * Two input modes:
 *  - Manual: distance + angle-to-top + angle-to-base typed in.
 *  - Device tilt: the `useDeviceOrientation` hook captures `beta` as the sighting
 *    angle; the user taps "Capture" while sighting the top, then the base.
 *
 * The live readout calls the engine's `measureByTangent` wrapped in a try/catch —
 * it throws on garbage input (non-positive distance, top below base, |angle| ≥ 89°),
 * and we surface a friendly message instead of crashing. No felling math here: the
 * engine owns the trig; this form only collects inputs and renders H ± ΔH, then
 * hands the resulting `HeightEstimate` up via `onMeasured`.
 *
 * Units: distance is entered/displayed through `useUnits` (SI stored internally);
 * angles are unit-agnostic degrees.
 */
import { useMemo, useState } from 'react';
import { measureByTangent, type TangentInput } from '../../engine/measure';
import type { HeightEstimate } from '../../engine/types';
import { useUnits } from '../../hooks/useUnits';
import { useUnitField } from '../../hooks/useUnitField';
import { useDeviceOrientation } from '../../hooks/useDeviceOrientation';
import { useCamera } from '../../hooks/useCamera';
import { NumericField } from '../../components/NumericField';
import { SightPanel } from '../../components/SightPanel';

interface TangentFormProps {
  onMeasured: (estimate: HeightEstimate) => void;
}

type AngleSlot = 'top' | 'base';

export function TangentForm({ onMeasured }: TangentFormProps) {
  const units = useUnits();
  const orientation = useDeviceOrientation();
  // Optional live-camera viewfinder (DB-11): display-only aiming aid. The tilt
  // sensor still takes the measurement; no camera state gates anything below.
  const camera = useCamera();

  // Raw string form state stays LOCAL to this feature (DB-0 / store note).
  // Distance is unit-bearing, so it goes through useUnitField (re-converts on a
  // unit toggle, DB-2 D2); the angle fields are unit-agnostic degrees.
  const distance = useUnitField('distance');
  const [angleTop, setAngleTop] = useState('');
  const [angleBase, setAngleBase] = useState('');

  const distanceM = units.parseInput(distance.value, 'distance');
  const angleTopDeg = angleTop.trim() === '' ? null : Number(angleTop);
  const angleBaseDeg = angleBase.trim() === '' ? null : Number(angleBase);

  // Live readout: only attempt a solve when all three are present + finite.
  const result = useMemo<
    { ok: true; estimate: HeightEstimate } | { ok: false; message: string } | null
  >(() => {
    if (
      distanceM === null ||
      angleTopDeg === null ||
      angleBaseDeg === null ||
      !Number.isFinite(angleTopDeg) ||
      !Number.isFinite(angleBaseDeg)
    ) {
      return null;
    }
    const input: TangentInput = { distanceM, angleTopDeg, angleBaseDeg };
    try {
      return { ok: true, estimate: measureByTangent(input) };
    } catch (err) {
      // measureByTangent throws on bad geometry; show a friendly message.
      const message =
        err instanceof Error
          ? friendlyMeasureError(err.message)
          : 'Could not compute a height from those values.';
      return { ok: false, message };
    }
  }, [distanceM, angleTopDeg, angleBaseDeg]);

  const capture = (slot: AngleSlot) => {
    if (orientation.beta === null) return;
    const rounded = orientation.beta.toFixed(1);
    if (slot === 'top') setAngleTop(rounded);
    else setAngleBase(rounded);
  };

  const sensorUnavailable =
    orientation.status === 'unsupported' || orientation.status === 'denied';

  const liveHeightLabel = result?.ok ? units.format(result.estimate.heightM, 'distance') : null;
  // The callout always carries the estimate framing (auditor P1, DB-11 §4):
  // a bare height over a live camera image would read as an instrument
  // measurement of the pictured tree.
  const liveBandLabel = result?.ok ? `± ${units.format(result.estimate.errorM, 'distance')}` : null;

  return (
    <div className="tangent-form">
      {/* ── Sighting viewfinder (live camera when enabled, illustration
             otherwise; reflects the real height either way) ───────────────── */}
      <SightPanel
        heightLabel={liveHeightLabel}
        bandLabel={liveBandLabel}
        stream={camera.status === 'active' ? camera.stream : null}
      />

      {/* ── Camera sight control (optional aiming aid; never gates anything) ── */}
      <div className="camera-row">
        {camera.status === 'idle' && (
          <button type="button" className="btn" onClick={() => void camera.start()}>
            Enable camera sight
          </button>
        )}
        {camera.status === 'starting' && (
          <button type="button" className="btn" disabled>
            Starting camera…
          </button>
        )}
        {camera.status === 'active' && (
          <button type="button" className="btn" onClick={camera.stop}>
            Turn off camera sight
          </button>
        )}
        {(camera.status === 'denied' || camera.status === 'unsupported') && (
          <p className="sensor-fallback" role="status">
            {camera.status === 'denied'
              ? 'Camera permission was declined.'
              : 'No camera is available here.'}{' '}
            The illustration sight works the same — the measurement is unchanged.
          </p>
        )}
      </div>

      {/* ── Device tilt capture ─────────────────────────────────────────── */}
      <div className="sensor-panel">
        <h3>Device tilt</h3>
        {orientation.status === 'prompt' && (
          <>
            <p className="method-note">
              Use your phone as a clinometer. We need permission to read the tilt sensor.
            </p>
            <button type="button" className="btn" onClick={orientation.requestAccess}>
              Enable tilt sensor
            </button>
          </>
        )}
        {orientation.status === 'idle' && (
          <button type="button" className="btn" onClick={orientation.requestAccess}>
            Start tilt sensor
          </button>
        )}
        {orientation.status === 'active' && (
          <div className="sensor-live">
            <p className="tilt-readout">
              <span className="stat-label">Live tilt</span>
              <span className="tilt-value">
                {orientation.beta === null ? '—' : `${orientation.beta.toFixed(1)}°`}
              </span>
            </p>
            <p className="method-note">
              Sight the <strong>top</strong> of the tree and capture, then the{' '}
              <strong>base</strong>.
            </p>
            <div className="capture-row">
              <button
                type="button"
                className="btn"
                disabled={orientation.beta === null}
                onClick={() => capture('top')}
              >
                Capture top angle
              </button>
              <button
                type="button"
                className="btn"
                disabled={orientation.beta === null}
                onClick={() => capture('base')}
              >
                Capture base angle
              </button>
            </div>
          </div>
        )}
        {sensorUnavailable && (
          <p className="sensor-fallback" role="status">
            {orientation.status === 'denied'
              ? 'Tilt permission was denied.'
              : "This device or browser doesn't expose a tilt sensor."}{' '}
            Enter the angles manually below.
          </p>
        )}
      </div>

      {/* ── Manual entry / captured values ──────────────────────────────── */}
      <NumericField
        id="tan-distance"
        label="Distance to tree"
        unit={units.label('distance')}
        value={distance.value}
        onChange={distance.onChange}
        min="0"
        placeholder="e.g. 15"
        hint="Horizontal distance from where you stand to the tree base."
      />
      <NumericField
        id="tan-angle-top"
        label="Angle to top"
        unit="°"
        value={angleTop}
        onChange={setAngleTop}
        placeholder="e.g. 40"
        hint="Above horizontal."
      />
      <NumericField
        id="tan-angle-base"
        label="Angle to base"
        unit="°"
        value={angleBase}
        onChange={setAngleBase}
        placeholder="e.g. 5"
        hint="Positive = base below you; negative = base above you (uphill)."
      />

      {/* ── Live readout ────────────────────────────────────────────────── */}
      <div className="readout" aria-live="polite">
        {result === null && <p className="readout-empty">Enter distance and both angles for a height.</p>}
        {result?.ok === false && <p className="readout-error">{result.message}</p>}
        {result?.ok === true && (
          <>
            <div className="stat-tiles">
              <div className="stat-tile">
                <div className="stat-label">Height</div>
                <div className="stat-value">
                  {units.format(result.estimate.heightM, 'distance', { withUnit: false })}
                  <span className="stat-unit"> {units.label('distance')}</span>
                </div>
              </div>
            </div>
            <p className="stat-meta">
              <span>± {units.format(result.estimate.errorM, 'distance')}</span>
              <span className="sep">·</span>
              <span>plans use worst case {units.format(result.estimate.heightM + result.estimate.errorM, 'distance')}</span>
            </p>
            <button type="button" className="btn btn-primary btn-block" onClick={() => onMeasured(result.estimate)}>
              Use this height for planning
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/** Map the engine's precise error strings to short, friendly guidance. */
function friendlyMeasureError(raw: string): string {
  if (raw.includes('non-positive height')) {
    return 'The top angle must be above the base angle. Check your readings.';
  }
  if (raw.includes('distanceM must be positive')) {
    return 'Distance must be greater than zero.';
  }
  if (raw.includes('sighting angles must be within')) {
    return 'Angles must be within ±89°. Step back from the tree and try again.';
  }
  return 'Those values don’t make a valid measurement. Check distance and angles.';
}
