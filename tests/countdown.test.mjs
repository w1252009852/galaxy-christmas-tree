import assert from 'node:assert/strict';
import test from 'node:test';
import {
  christmasTimestamp,
  describeCountdown,
  formatCountdown,
  getCountdownState,
  setupCountdown,
} from '../src/ui/Countdown.js';

test('counts down to this year’s Christmas Day before it arrives', () => {
  const now = new Date(2026, 11, 18, 0, 40, 41, 0).getTime();
  const state = getCountdownState(now);
  assert.equal(state.phase, 'countdown');
  assert.equal(state.target, christmasTimestamp(2026));
  assert.deepEqual(
    { days: state.days, hours: state.hours, minutes: state.minutes, seconds: state.seconds },
    { days: 6, hours: 23, minutes: 19, seconds: 19 },
  );
  assert.equal(new Date(state.target).getMonth(), 11);
  assert.equal(new Date(state.target).getDate(), 25);
  assert.equal(new Date(state.target).getHours(), 0);
});

test('rounds remaining time down to whole seconds, never above the real wait', () => {
  const oneSecondLeft = getCountdownState(new Date(2026, 11, 24, 23, 59, 59, 0).getTime());
  assert.deepEqual(
    { days: oneSecondLeft.days, hours: oneSecondLeft.hours, minutes: oneSecondLeft.minutes, seconds: oneSecondLeft.seconds },
    { days: 0, hours: 0, minutes: 0, seconds: 1 },
  );
  const lessThanOneSecond = getCountdownState(new Date(2026, 11, 24, 23, 59, 59, 500).getTime());
  assert.equal(lessThanOneSecond.seconds, 0);
  assert.equal(lessThanOneSecond.phase, 'countdown');
});

test('switches to the Christmas phase for the whole local Christmas Day', () => {
  for (const [h, m, s] of [[0, 0, 0], [9, 30, 15], [23, 59, 59]]) {
    const state = getCountdownState(new Date(2026, 11, 25, h, m, s, 0).getTime());
    assert.equal(state.phase, 'christmas');
    assert.equal(state.target, christmasTimestamp(2026));
  }
});

test('after Christmas Day it targets next year’s Christmas', () => {
  const boxingDay = getCountdownState(new Date(2026, 11, 26, 0, 0, 0, 0).getTime());
  assert.equal(boxingDay.phase, 'countdown');
  assert.equal(boxingDay.target, christmasTimestamp(2027));
  assert.deepEqual(
    { days: boxingDay.days, hours: boxingDay.hours, minutes: boxingDay.minutes, seconds: boxingDay.seconds },
    { days: 364, hours: 0, minutes: 0, seconds: 0 },
  );

  const newYear = getCountdownState(new Date(2027, 0, 1, 0, 0, 0, 0).getTime());
  assert.equal(newYear.target, christmasTimestamp(2027));
  assert.equal(newYear.days, 358);

  // 2028 是闰年：2027-12-26 → 2028-12-25 共 365 天
  const leapTarget = getCountdownState(new Date(2027, 11, 26, 0, 0, 0, 0).getTime());
  assert.equal(leapTarget.target, christmasTimestamp(2028));
  assert.equal(leapTarget.days, 365);
});

test('formats numbers as two digits and keeps three-digit day counts', () => {
  assert.deepEqual(
    formatCountdown({ days: 6, hours: 3, minutes: 8, seconds: 9 }),
    { days: '06', hours: '03', minutes: '08', seconds: '09' },
  );
  assert.equal(formatCountdown({ days: 364, hours: 0, minutes: 0, seconds: 0 }).days, '364');
});

test('describes the countdown for assistive tech', () => {
  assert.equal(
    describeCountdown({ phase: 'countdown', days: 6, hours: 23, minutes: 7, seconds: 55 }),
    '距离圣诞节还有 6 天 23 小时 7 分钟',
  );
  assert.equal(
    describeCountdown({ phase: 'countdown', days: 0, hours: 0, minutes: 42, seconds: 10 }),
    '距离圣诞节还有 42 分钟',
  );
  assert.equal(describeCountdown({ phase: 'christmas' }), '今天是圣诞节，圣诞快乐');
});

function fakeEl() {
  const classes = new Set();
  const attrs = new Map();
  return {
    textContent: '',
    offsetWidth: 0,
    classList: {
      add: (name) => classes.add(name),
      remove: (name) => classes.delete(name),
      contains: (name) => classes.has(name),
      toggle: (name, force) => {
        const on = force === undefined ? !classes.has(name) : Boolean(force);
        if (on) classes.add(name);
        else classes.delete(name);
        return on;
      },
    },
    getAttribute: (name) => (attrs.has(name) ? attrs.get(name) : null),
    setAttribute: (name, value) => attrs.set(name, String(value)),
    addEventListener() {},
    removeEventListener() {},
  };
}

test('setupCountdown ticks every second, aligns to the second boundary and flips into Christmas mode at midnight', (t) => {
  const start = new Date(2026, 11, 24, 23, 59, 58, 500).getTime();
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: start });

  const root = fakeEl();
  const els = {
    '#countdown-clock': fakeEl(),
    '#countdown-caption': fakeEl(),
    '#countdown-celebrate': fakeEl(),
    '#cd-days': fakeEl(),
    '#cd-hours': fakeEl(),
    '#cd-minutes': fakeEl(),
    '#cd-seconds': fakeEl(),
  };
  els['#countdown-celebrate'].classList.add('hidden');
  root.querySelector = (selector) => els[selector] ?? null;

  const handle = setupCountdown(root);
  assert.equal(els['#cd-days'].textContent, '00');
  assert.equal(els['#cd-seconds'].textContent, '01');
  assert.equal(els['#countdown-clock'].classList.contains('hidden'), false);
  assert.equal(els['#countdown-celebrate'].classList.contains('hidden'), true);
  assert.equal(root.getAttribute('aria-label'), '距离圣诞节还有 0 分钟');
  assert.ok(els['#cd-seconds'].classList.contains('is-tick'));

  // 距下一个整秒还有 500ms，再加 8ms 对齐补偿
  t.mock.timers.tick(508);
  assert.equal(els['#cd-seconds'].textContent, '00');
  assert.equal(root.classList.contains('is-christmas'), false);

  t.mock.timers.tick(1000);
  assert.equal(root.classList.contains('is-christmas'), true);
  assert.equal(els['#countdown-clock'].classList.contains('hidden'), true);
  assert.equal(els['#countdown-caption'].classList.contains('hidden'), true);
  assert.equal(els['#countdown-celebrate'].classList.contains('hidden'), false);
  assert.equal(root.getAttribute('aria-label'), '今天是圣诞节，圣诞快乐');

  handle.stop();
});
