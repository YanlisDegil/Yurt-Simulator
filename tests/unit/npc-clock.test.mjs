import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DAY_MINUTES,
  formatClock,
  parseClock,
  windowAt,
  isStudyWindow,
  minutesUntilNextWindow,
  createGameClock,
  SCHEDULE_WINDOWS
} from '../../src/game/clock.js';

test('saat biçimlendirme ve ayrıştırma', () => {
  assert.equal(formatClock(0), '00:00');
  assert.equal(formatClock(19 * 60), '19:00');
  assert.equal(formatClock(21 * 60 + 30), '21:30');
  assert.equal(formatClock(DAY_MINUTES + 65), '01:05');
  assert.equal(formatClock(-5), '23:55');
  assert.equal(parseClock('19:00'), 1140);
  assert.equal(parseClock('7:05'), 425);
  assert.equal(parseClock('24:00'), null);
  assert.equal(parseClock('19:60'), null);
  assert.equal(parseClock('akşam'), null);
});

test('master program: etüt 19:00–20:00, teneffüs 20:15, ikinci etüt 21:30', () => {
  assert.equal(windowAt(18 * 60 + 59).id, 'free');
  assert.equal(windowAt(19 * 60).id, 'study-1');
  assert.equal(windowAt(19 * 60 + 59).id, 'study-1');
  assert.equal(windowAt(20 * 60).id, 'break');
  assert.equal(windowAt(20 * 60 + 14).id, 'break');
  assert.equal(windowAt(20 * 60 + 15).id, 'study-2');
  assert.equal(windowAt(21 * 60 + 29).id, 'study-2');
  assert.equal(windowAt(21 * 60 + 30).id, 'evening');
  assert.equal(isStudyWindow('study-1'), true);
  assert.equal(isStudyWindow('study-2'), true);
  assert.equal(isStudyWindow('break'), false);
  // Tüm pencereler tanımlı ve ardışık
  assert.ok(SCHEDULE_WINDOWS.length >= 8);
  for (const window of SCHEDULE_WINDOWS) {
    assert.ok(window.label.length > 3, `${window.id}: etiket yok`);
    assert.ok(window.start >= 0 && window.start < DAY_MINUTES);
  }
});

test('gece yarısını saran pencere doğru eşleşir', () => {
  assert.equal(windowAt(23 * 60 + 45).id, 'lights-out');
  assert.equal(windowAt(3 * 60).id, 'lights-out');
  assert.equal(windowAt(6 * 60 + 40).id, 'morning');
});

test('sonraki pencereye kalan dakika', () => {
  assert.equal(minutesUntilNextWindow(19 * 60 + 30), 30);
  assert.equal(minutesUntilNextWindow(20 * 60 + 10), 5);
  assert.equal(minutesUntilNextWindow(21 * 60 + 29), 1);
  assert.equal(minutesUntilNextWindow(18 * 60), 60);
});

test('oyun saati: ilerleme, sarma ve duraklatma', () => {
  const clock = createGameClock({ startMinutes: 18 * 60 + 40, scale: 2 });
  assert.equal(clock.text(), '18:40');
  assert.equal(clock.isStudy(), false);
  clock.tick(10); // 10 s × 2 dk/s = 20 dk
  assert.equal(clock.text(), '19:00');
  assert.equal(clock.isStudy(), true);
  assert.equal(clock.window().id, 'study-1');
  clock.tick(30); // 60 dk → 20:00
  assert.equal(clock.text(), '20:00');
  assert.equal(clock.window().id, 'break');
  clock.pause(true);
  clock.tick(1000);
  assert.equal(clock.text(), '20:00', 'duraklatılmış saat ilerlememeli');
  clock.pause(false);
  clock.advanceGameMinutes(15);
  assert.equal(clock.text(), '20:15');
  assert.equal(clock.window().id, 'study-2');
  const snapshot = clock.snapshot();
  assert.equal(snapshot.study, true);
  assert.equal(snapshot.phaseLabel, 'İkinci etüt');
  assert.ok(snapshot.untilNext > 0);
  // Gece yarısı sarması
  clock.setMinutes(23 * 60 + 55);
  clock.tick(10);
  assert.equal(clock.text(), '00:15');
});
