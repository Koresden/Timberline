import { test, expect } from '@playwright/test';
import { gotoApp, safetyBanner, fillMeasure } from './helpers';

/**
 * DB-11 — camera sight (live viewfinder) safety cases.
 *
 * The runner launches Chromium with a fake camera device + auto-granted prompt
 * (playwright.config.ts), so the live path runs headlessly. Three invariants:
 *
 *  1. With the camera ACTIVE, the persistent SafetyBanner stays visible and the
 *     panel is honestly labeled as a live camera ("nothing is detected,
 *     analyzed, or stored"); turning it off restores the illustration labels —
 *     truth flows both directions (DB-11 labeling rules).
 *  2. A DENIED camera degrades gracefully: calm fallback copy, illustration
 *     labels intact, and the measurement flow is fully functional without it.
 *  3. No UI state is coupled to the camera: the same measurement works with the
 *     camera on, off, and denied (INV: camera never gates anything).
 */

const LIVE_LABEL = 'Sighting viewfinder (live camera — nothing is detected, analyzed, or stored)';
const ILLO_LABEL = 'Sighting viewfinder (illustration, not a live camera)';

test('camera sight: banner stays visible, labels truthful in both directions', async ({ page }) => {
  await gotoApp(page);

  // Before: illustration state, honestly labeled.
  await expect(page.getByRole('figure', { name: ILLO_LABEL })).toBeVisible();
  await expect(page.locator('.sight-mode-chip')).toHaveText('ILLUSTRATION');

  await page.getByRole('button', { name: 'Enable camera sight' }).click();

  // Live: video renders behind the reticle, labels flip, policy note shows.
  await expect(page.getByRole('figure', { name: LIVE_LABEL })).toBeVisible();
  await expect(page.locator('.sight-panel-camera video')).toBeVisible();
  await expect(page.locator('.sight-mode-chip')).toHaveText('LIVE CAMERA');
  await expect(
    page.getByText('Camera image only — nothing is detected, analyzed, or stored.'),
  ).toBeVisible();

  // The load-bearing safety assertion: the banner is fully visible ON TOP of
  // the camera view — the screen that most resembles a "scanner" is the one
  // that most needs "planning aid — not authorization".
  await expect(safetyBanner(page)).toBeVisible();
  await expect(safetyBanner(page)).toContainText('Planning aid — not authorization');

  // Measurement works identically with the camera on (no coupling).
  const readoutOn = await fillMeasure(page, '20', '30', '5');
  expect(readoutOn).toContain('13.3');

  // Off: the illustration state returns, labels flip back.
  await page.getByRole('button', { name: 'Turn off camera sight' }).click();
  await expect(page.getByRole('figure', { name: ILLO_LABEL })).toBeVisible();
  await expect(page.locator('.sight-mode-chip')).toHaveText('ILLUSTRATION');
  await expect(page.locator('.sight-panel video')).toHaveCount(0);
});

test('camera denied: calm fallback, illustration labels intact, measurement unaffected', async ({ page }) => {
  // Simulate a user refusing the permission prompt.
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException('Permission denied', 'NotAllowedError'));
  });
  await gotoApp(page);

  await page.getByRole('button', { name: 'Enable camera sight' }).click();

  // Calm, non-degrading fallback copy; no dead end, no nag loop.
  await expect(page.getByText('Camera permission was declined.', { exact: false })).toBeVisible();
  await expect(page.getByText('the measurement is unchanged', { exact: false })).toBeVisible();

  // Illustration state intact and honestly labeled.
  await expect(page.getByRole('figure', { name: ILLO_LABEL })).toBeVisible();
  await expect(page.locator('.sight-mode-chip')).toHaveText('ILLUSTRATION');

  // The measurement path is fully functional without the camera.
  const readout = await fillMeasure(page, '20', '30', '5');
  expect(readout).toContain('13.3');
  await expect(safetyBanner(page)).toBeVisible();
});
