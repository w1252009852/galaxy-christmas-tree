const CHRISTMAS_MONTH = 11; // 12 月（Date 月份从 0 开始）
const CHRISTMAS_DAY = 25;
const CHRISTMAS_LABEL = '今天是圣诞节，圣诞快乐';

/** 指定年份圣诞节（12 月 25 日 00:00:00 本地时间）的时间戳。 */
export function christmasTimestamp(year) {
  return new Date(year, CHRISTMAS_MONTH, CHRISTMAS_DAY, 0, 0, 0, 0).getTime();
}

/**
 * 计算距离下一个圣诞节的倒计时。
 * 圣诞节当天（本地时间 12 月 25 日 00:00–23:59:59）返回 phase: 'christmas'；
 * 12 月 26 日起自动瞄准下一年圣诞节。
 */
export function getCountdownState(now = Date.now()) {
  const current = new Date(now);
  const year = current.getFullYear();
  if (current.getMonth() === CHRISTMAS_MONTH && current.getDate() === CHRISTMAS_DAY) {
    return {
      phase: 'christmas',
      target: christmasTimestamp(year),
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
    };
  }
  const thisYear = christmasTimestamp(year);
  const target = now < thisYear ? thisYear : christmasTimestamp(year + 1);
  const totalSeconds = Math.max(0, Math.floor((target - now) / 1000));
  return {
    phase: 'countdown',
    target,
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
  };
}

const pad2 = (value) => String(value).padStart(2, '0');

/** 将倒计时数值格式化为两位字符串。 */
export function formatCountdown(state) {
  return {
    days: pad2(state.days),
    hours: pad2(state.hours),
    minutes: pad2(state.minutes),
    seconds: pad2(state.seconds),
  };
}

/** 供读屏使用的文字描述（精确到分钟，避免每秒播报）。 */
export function describeCountdown(state) {
  if (state.phase === 'christmas') return CHRISTMAS_LABEL;
  const parts = [];
  if (state.days > 0) parts.push(`${state.days} 天`);
  if (state.days > 0 || state.hours > 0) parts.push(`${state.hours} 小时`);
  parts.push(`${state.minutes} 分钟`);
  return `距离圣诞节还有 ${parts.join(' ')}`;
}

/**
 * 绑定页面上的 #countdown 倒计时组件：每秒刷新、整秒对齐、切后台暂停并在回来时立即校准。
 * @param {Element | null} root 倒计时根节点
 * @param {() => number} now 当前时间戳（便于测试注入）
 */
export function setupCountdown(root = globalThis.document?.getElementById('countdown'), now = () => Date.now()) {
  if (!root) return null;
  const doc = globalThis.document;
  const find = (selector) => root.querySelector(selector);
  const clockEl = find('#countdown-clock');
  const captionEl = find('#countdown-caption');
  const celebrateEl = find('#countdown-celebrate');
  const fields = {
    days: find('#cd-days'),
    hours: find('#cd-hours'),
    minutes: find('#cd-minutes'),
    seconds: find('#cd-seconds'),
  };
  let timer = 0;
  let lastSecond = -1;
  let lastLabelKey = '';

  const pulse = (el) => {
    if (!el) return;
    el.classList.remove('is-tick');
    void el.offsetWidth; // 强制回流，重新触发逐秒跳动动画
    el.classList.add('is-tick');
  };

  const render = () => {
    const state = getCountdownState(now());
    const isChristmas = state.phase === 'christmas';
    root.classList.toggle('is-christmas', isChristmas);
    clockEl?.classList.toggle('hidden', isChristmas);
    captionEl?.classList.toggle('hidden', isChristmas);
    celebrateEl?.classList.toggle('hidden', !isChristmas);
    if (isChristmas) {
      lastSecond = -1;
      lastLabelKey = '';
      if (root.getAttribute('aria-label') !== CHRISTMAS_LABEL) root.setAttribute('aria-label', CHRISTMAS_LABEL);
      return state;
    }
    const text = formatCountdown(state);
    for (const [key, el] of Object.entries(fields)) {
      if (el && el.textContent !== text[key]) el.textContent = text[key];
    }
    if (state.seconds !== lastSecond) {
      lastSecond = state.seconds;
      pulse(fields.seconds);
    }
    const labelKey = `${state.days}-${state.hours}-${state.minutes}`;
    if (labelKey !== lastLabelKey) {
      lastLabelKey = labelKey;
      root.setAttribute('aria-label', describeCountdown(state));
    }
    return state;
  };

  const schedule = () => {
    clearTimeout(timer);
    // 对齐到下一个整秒边界，避免 setTimeout 累计漂移
    timer = setTimeout(() => {
      render();
      schedule();
    }, 1000 - (now() % 1000) + 8);
  };

  const onVisibilityChange = () => {
    clearTimeout(timer);
    if (doc?.hidden) return;
    render();
    schedule();
  };

  const win = globalThis.window;
  for (const el of Object.values(fields)) {
    el?.addEventListener?.('animationend', () => el.classList.remove('is-tick'));
  }
  doc?.addEventListener('visibilitychange', onVisibilityChange);
  win?.addEventListener?.('pageshow', onVisibilityChange);

  render();
  schedule();

  return {
    render,
    stop() {
      clearTimeout(timer);
      doc?.removeEventListener('visibilitychange', onVisibilityChange);
      win?.removeEventListener?.('pageshow', onVisibilityChange);
    },
  };
}
