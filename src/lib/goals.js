// Logic tính mục tiêu ngày/tháng, quỹ riêng và thống kê bổ sung (Mốc 7: mục 5.2–5.4).
import { getWeekdayIndex, parseDateKey } from './dates.js';

function dayCountInclusive(startKey, endKey) {
  const a = parseDateKey(startKey);
  const b = parseDateKey(endKey);
  if (!a || !b || b < a) return 1;
  return Math.round((b - a) / 86400000) + 1;
}

/**
 * Tìm danh sách ID danh mục "work" (ưu tiên systemKey === 'work' hoặc tên === 'work').
 */
export function findWorkCategoryIds(categories) {
  const ids = new Set();
  for (const c of categories || []) {
    if (c.kind === 'in' && (c.systemKey === 'work' || String(c.name || '').trim().toLowerCase() === 'work')) {
      ids.add(c.id);
    }
  }
  return ids;
}

function calcDayValue(dayTxs, workCatIds, mode) {
  let workIn = 0;
  let allIn = 0;
  let allOut = 0;
  for (const tx of dayTxs) {
    if (tx.kind === 'in') {
      allIn += tx.amount;
      if (workCatIds.has(tx.catId)) workIn += tx.amount;
    } else if (tx.kind === 'out') {
      allOut += tx.amount;
    }
  }
  let achieved = workIn;
  if (mode === 'income') achieved = allIn;
  else if (mode === 'net') achieved = allIn - allOut;
  else if (mode === 'work_net') achieved = workIn - allOut;
  return { achieved, allIn, allOut, workIn };
}

/**
 * Tiến độ mục tiêu trong một ngày cụ thể.
 */
export function computeDailyGoalProgress({
  transactions,
  workCatIds,
  dateKey,
  dailyGoal = 300000,
  mode = 'work',
}) {
  const dayTxs = transactions.filter((t) => t.date === dateKey);
  const { achieved, allIn, allOut } = calcDayValue(dayTxs, workCatIds, mode);
  const target = Math.max(0, Math.trunc(Number(dailyGoal) || 0));
  const remaining = Math.max(0, target - achieved);
  const percent = target > 0 ? Math.max(0, Math.round((achieved / target) * 1000) / 10) : 0;

  return {
    achieved,
    target,
    remaining,
    percent,
    met: target > 0 && achieved >= target,
    todayIncome: allIn,
    todayExpense: allOut,
  };
}

/**
 * Tiến độ mục tiêu tháng + dự báo tốc độ + thống kê bổ sung (5.2, 5.4).
 */
export function computeMonthlyGoalAndStats({
  transactions,
  workCatIds,
  periodStart,
  periodEnd,
  todayKey,
  dailyGoal = 300000,
  mode = 'work',
}) {
  const totalDays = dayCountInclusive(periodStart, periodEnd);
  const targetDay = Math.max(0, Math.trunc(Number(dailyGoal) || 0));
  const monthlyTarget = targetDay * totalDays;

  let elapsedDays = totalDays;
  if (todayKey < periodStart) elapsedDays = 1;
  else if (todayKey <= periodEnd) elapsedDays = dayCountInclusive(periodStart, todayKey);

  // Gom giao dịch theo từng ngày trong kỳ
  const byDate = new Map();
  for (const tx of transactions) {
    if (tx.date < periodStart || tx.date > periodEnd) continue;
    let arr = byDate.get(tx.date);
    if (!arr) {
      arr = [];
      byDate.set(tx.date, arr);
    }
    arr.push(tx);
  }

  let collected = 0;
  let daysMetGoal = 0;
  let bestDay = null;
  // Thống kê trung bình thu theo thứ trong tuần (0=CN..6=T7)
  const weekdaySum = [0, 0, 0, 0, 0, 0, 0];
  const weekdayDays = [0, 0, 0, 0, 0, 0, 0];

  for (const [dateKey, list] of byDate.entries()) {
    const { achieved, allIn } = calcDayValue(list, workCatIds, mode);
    collected += achieved;
    if (targetDay > 0 && achieved >= targetDay) daysMetGoal += 1;
    if (allIn > 0) {
      if (!bestDay || allIn > bestDay.amount) {
        bestDay = { date: dateKey, amount: allIn };
      }
      const wd = getWeekdayIndex(dateKey);
      if (wd >= 0) {
        weekdaySum[wd] += allIn;
        weekdayDays[wd] += 1;
      }
    }
  }

  const remaining = Math.max(0, monthlyTarget - collected);
  const dailyPace = Math.round(collected / Math.max(1, elapsedDays));
  const forecast = dailyPace * totalDays;
  const percent = monthlyTarget > 0 ? Math.max(0, Math.round((collected / monthlyTarget) * 1000) / 10) : 0;

  // Thứ tự T2..CN
  const avgByWeekday = [1, 2, 3, 4, 5, 6, 0].map((wd) => ({
    weekday: wd,
    avg: weekdayDays[wd] > 0 ? Math.round(weekdaySum[wd] / weekdayDays[wd]) : 0,
    activeDays: weekdayDays[wd],
  }));

  return {
    totalDays,
    elapsedDays,
    monthlyTarget,
    collected,
    remaining,
    dailyPace,
    forecast,
    percent,
    daysMetGoal,
    bestDay,
    avgByWeekday,
  };
}

/**
 * Tính tiến độ một quỹ riêng.
 */
export function computeFundProgress(fund, todayKey) {
  const saved = (fund.contributions || []).reduce((acc, c) => acc + (Number(c.amount) || 0), 0);
  const target = Math.max(0, Math.trunc(Number(fund.target) || 0));
  const remaining = Math.max(0, target - saved);
  const percent = target > 0 ? Math.round((saved / target) * 1000) / 10 : 0;

  let daysLeft = null;
  let suggestedPerDay = null;
  if (fund.deadline) {
    const a = parseDateKey(todayKey);
    const b = parseDateKey(fund.deadline);
    if (a && b) {
      daysLeft = Math.max(0, Math.round((b - a) / 86400000));
      suggestedPerDay = remaining === 0 ? 0 : daysLeft > 0 ? Math.ceil(remaining / daysLeft) : remaining;
    }
  }

  return {
    saved,
    target,
    remaining,
    percent,
    daysLeft,
    suggestedPerDay,
  };
}
