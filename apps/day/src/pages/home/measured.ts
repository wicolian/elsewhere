import { columns, rows } from "../../../../../packages/day-rules/results/2-troubles.json";

const total = (name: string) => {
  const column = columns.indexOf(name);
  return rows.reduce((sum, row) => sum + Number(row[column]), 0);
};

/** What `pnpm --filter day-rules numbers` last found. The page says what was measured, whatever that is. */
export const MEASURED = {
  days: total("Days"),
  possible: total("Can be saved"),
  saved: total("Saved by all eight plans"),
};
