import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SETTINGS,
  SETTINGS_LIMITS,
  normalizeSettings,
  serializeSettings,
  settingsToInput
} from '../../src/game/settings.js';

test('boş/bozuk kayıt varsayılanlara döner', () => {
  const clean = normalizeSettings(null);
  assert.deepEqual(clean, { ...DEFAULT_SETTINGS });
  assert.equal(normalizeSettings('bozuk').mouseSensitivity, DEFAULT_SETTINGS.mouseSensitivity);
});

test('hassasiyet sınırların içine kırpılır', () => {
  const fast = normalizeSettings({ mouseSensitivity: 99, touchSensitivity: 99 });
  assert.equal(fast.mouseSensitivity, SETTINGS_LIMITS.mouseSensitivity.max);
  assert.equal(fast.touchSensitivity, SETTINGS_LIMITS.touchSensitivity.max);
  const slow = normalizeSettings({ mouseSensitivity: -5, touchSensitivity: 0 });
  assert.equal(slow.mouseSensitivity, SETTINGS_LIMITS.mouseSensitivity.min);
  assert.equal(slow.touchSensitivity, SETTINGS_LIMITS.touchSensitivity.min);
});

test('görüş açısı tam sayıya yuvarlanır ve sınırlanır', () => {
  assert.equal(normalizeSettings({ fov: 72.6 }).fov, 73);
  assert.equal(normalizeSettings({ fov: 120 }).fov, SETTINGS_LIMITS.fov.max);
  assert.equal(normalizeSettings({ fov: 10 }).fov, SETTINGS_LIMITS.fov.min);
});

test('bilinmeyen kalite modu otomatiğe döner, invertY yalnız true kabul eder', () => {
  assert.equal(normalizeSettings({ quality: 'ultra' }).quality, 'auto');
  assert.equal(normalizeSettings({ quality: 'low' }).quality, 'low');
  assert.equal(normalizeSettings({ invertY: 'evet' }).invertY, false);
  assert.equal(normalizeSettings({ invertY: true }).invertY, true);
});

test('serileştirme tekrar okunabilir ve giriş ayarları ölçeklenir', () => {
  const settings = normalizeSettings({ mouseSensitivity: 1.5, touchSensitivity: 1.2, invertY: true, fov: 80 });
  assert.deepEqual(normalizeSettings(JSON.parse(serializeSettings(settings))), settings);
  const input = settingsToInput(settings);
  assert.ok(Math.abs(input.sensitivity - 0.0022 * 1.5) < 1e-9);
  assert.ok(Math.abs(input.touchSensitivity - 1.25 * 1.2) < 1e-9);
  assert.equal(input.invertY, true);
  assert.equal(input.fov, 80);
});
