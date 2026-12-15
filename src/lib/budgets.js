// Logic tính tiến độ ngân sách (mục 4.4 đặc tả) — thuần hàm, dễ kiểm thử bằng Vitest.

/**
 * Tính tổng ngân sách và từng danh mục chi tiêu trong kỳ.
 * budgets: { total: number | null, byCat: Record<string, number> }
 */
export function computeBudgetProgress({ categories, transactions, budgets, includeUnset = true }) {
  const spentByCat = new Map();
  let allSpent = 0;

  for (const tx of transactions) {
    if (tx.kind !== 'out') continue;
    allSpent += tx.amount;
    spentByCat.set(tx.catId, (spentByCat.get(tx.catId) || 0) + tx.amount);
  }

  let sumByCategory = 0;
  let spentInBudgetedCats = 0;

  const items = categories.map((cat) => {
    const bVal = budgets?.byCat?.[cat.id];
    const budgetAmount = Number.isInteger(bVal) && bVal > 0 ? bVal : null;
    const spent = spentByCat.get(cat.id) || 0;
    if (budgetAmount !== null) {
      sumByCategory += budgetAmount;
      spentInBudgetedCats += spent;
    }
    const remaining = budgetAmount !== null ? budgetAmount - spent : null;
    const percent = budgetAmount !== null ? Math.round((spent / budgetAmount) * 1000) / 10 : 0;
    const isOver = budgetAmount !== null && spent > budgetAmount;
    return {
      catId: cat.id,
      name: cat.name,
      icon: cat.icon,
      color: cat.color,
      budgetAmount,
      spent,
      remaining,
      percent,
      isOver,
    };
  });

  const explicitTotal = Number.isInteger(budgets?.total) && budgets.total > 0 ? budgets.total : null;
  const totalBudget = explicitTotal !== null ? explicitTotal : sumByCategory > 0 ? sumByCategory : null;
  const totalSpent = includeUnset ? allSpent : spentInBudgetedCats;
  const totalRemaining = totalBudget !== null ? totalBudget - totalSpent : null;
  const totalPercent = totalBudget !== null ? Math.round((totalSpent / totalBudget) * 1000) / 10 : 0;
  const isOver = totalBudget !== null && totalSpent > totalBudget;

  return {
    totalBudget,
    explicitTotal,
    sumByCategory,
    totalSpent,
    totalRemaining,
    totalPercent,
    isOver,
    items,
  };
}
