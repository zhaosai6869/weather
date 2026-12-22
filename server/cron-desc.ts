import cron from 'node-cron';

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function describeField(
  field: string,
  unit: string,
  names?: string[]
): string | null {
  if (field === '*') return null;
  if (field === '?') return null;

  if (/^\*\/\d+$/.test(field)) {
    const step = Number(field.slice(2));
    return `每${step}${unit}`;
  }

  if (/^\d+$/.test(field)) {
    const n = Number(field);
    if (names) return names[n] ?? `${n}${unit}`;
    return `${n}${unit}`;
  }

  if (field.includes(',')) {
    const parts = field.split(',').map((p) => describeField(p.trim(), unit, names));
    if (parts.some((p) => p == null && p !== null)) {
      // keep going with raw
    }
    return parts
      .map((p, i) => {
        const raw = field.split(',')[i].trim();
        if (p) return p.replace(new RegExp(unit + '$'), '');
        if (names && /^\d+$/.test(raw)) return names[Number(raw)] ?? raw;
        return raw;
      })
      .join('、') + (names ? '' : unit);
  }

  if (/^\d+-\d+$/.test(field)) {
    const [a, b] = field.split('-').map(Number);
    if (names) return `${names[a] ?? a}至${names[b] ?? b}`;
    return `${a}至${b}${unit}`;
  }

  if (/^\d+-\d+\/\d+$/.test(field)) {
    const [range, step] = field.split('/');
    const [a, b] = range.split('-');
    return `${a}至${b}${unit}每隔${step}${unit}`;
  }

  return field;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** 将 5 段 cron 转成中文说明（覆盖常见写法） */
export function describeCron(expression: string): string {
  const expr = expression.trim();
  const parts = expr.split(/\s+/);
  if (parts.length !== 5) {
    throw new Error('需为 5 段 cron：分 时 日 月 周');
  }
  if (!cron.validate(expr)) {
    throw new Error('cron 表达式无效');
  }

  const [minute, hour, dayOfMonth, month, dayOfWeek] = parts;

  // 每天固定若干时刻：0 8,12,18 * * *
  if (
    /^\d+$/.test(minute) &&
    /^[\d,]+$/.test(hour) &&
    dayOfMonth === '*' &&
    month === '*' &&
    (dayOfWeek === '*' || dayOfWeek === '?')
  ) {
    const times = hour.split(',').map((h) => `${pad2(Number(h))}:${pad2(Number(minute))}`);
    if (times.length === 1) return `每天 ${times[0]} 执行`;
    return `每天 ${times.join('、')} 各执行一次`;
  }

  // 每隔 N 分钟：*/30 * * * *
  if (
    /^\*\/\d+$/.test(minute) &&
    hour === '*' &&
    dayOfMonth === '*' &&
    month === '*' &&
    (dayOfWeek === '*' || dayOfWeek === '?')
  ) {
    return `每 ${minute.slice(2)} 分钟执行一次`;
  }

  // 每小时整点：0 * * * *
  if (
    minute === '0' &&
    hour === '*' &&
    dayOfMonth === '*' &&
    month === '*' &&
    (dayOfWeek === '*' || dayOfWeek === '?')
  ) {
    return '每小时整点执行';
  }

  // 每周几：0 8 * * 1,3,5
  if (
    /^\d+$/.test(minute) &&
    /^\d+$/.test(hour) &&
    dayOfMonth === '*' &&
    month === '*' &&
    dayOfWeek !== '*' &&
    dayOfWeek !== '?'
  ) {
    const days = dayOfWeek
      .split(',')
      .map((d) => {
        if (/^\d+$/.test(d)) return WEEKDAYS[Number(d)] ?? d;
        if (/^\d+-\d+$/.test(d)) {
          const [a, b] = d.split('-').map(Number);
          return `${WEEKDAYS[a] ?? a}至${WEEKDAYS[b] ?? b}`;
        }
        return d;
      })
      .join('、');
    return `每${days} ${pad2(Number(hour))}:${pad2(Number(minute))} 执行`;
  }

  const bits: string[] = [];
  const m = describeField(minute, '分');
  const h = describeField(hour, '点');
  const dom = describeField(dayOfMonth, '日');
  const mon = describeField(month, '月');
  const dow = describeField(dayOfWeek, '周', WEEKDAYS);

  if (mon) bits.push(mon);
  if (dom) bits.push(`每月${dom.replace(/日$/, '')}日`);
  if (dow) bits.push(dow.startsWith('周') ? `每${dow}` : dow);
  if (h && m) bits.push(`${h.replace(/点$/, '')}:${pad2(Number(minute) || 0)}`.replace(/^(\d+):/, (_, x) => `${pad2(Number(x))}:`));
  else {
    if (h) bits.push(h);
    if (m) bits.push(m);
  }

  if (!bits.length) return '按表达式周期执行';
  return bits.join('，') + ' 执行';
}

export function validateCron(expression: string): { valid: boolean; message: string } {
  const expr = expression.trim();
  if (!expr) {
    return { valid: false, message: '请填写 cron 表达式' };
  }
  try {
    const message = describeCron(expr);
    return { valid: true, message };
  } catch (err) {
    return {
      valid: false,
      message: err instanceof Error ? err.message : 'cron 表达式无效',
    };
  }
}
