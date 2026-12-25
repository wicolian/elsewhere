/** One file for each thing that was measured, written by a script in packages/day-rules. */
type Result = {
  title: string;
  /** What was done, and what the numbers do not say. */
  says: string[];
  /** The command that writes this file. */
  command: string;
  columns: string[];
  rows: (string | number)[][];
};

const RESULTS = Object.entries(
  import.meta.glob<Result>("../../../../../packages/day-rules/results/*.json", {
    eager: true,
    import: "default",
  }),
);

/** The half about the day planner. While nothing was measured there is nothing to say, not even that. */
export function PlannerNumbers() {
  if (!RESULTS.length) return null;
  return (
    <>
      <h2 id="how-good-are-the-plans">
        <a href="#how-good-are-the-plans">How good are the plans?</a>
      </h2>
      {RESULTS.map(([file, { title, says, command, columns, rows }]) => (
        <section key={file} className="planned">
          <h3>{title}</h3>
          {says.map((one) => (
            <p key={one}>{one}</p>
          ))}
          <div className="table" role="region" aria-label={title} tabIndex={0}>
            <table>
              <thead>
                <tr>
                  {columns.map((name) => (
                    <th key={name} scope="col">
                      {name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={String(row[0])}>
                    {row.map((cell, i) => (
                      <td key={columns[i]}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            Run it yourself: <code>{command}</code>
          </p>
        </section>
      ))}
    </>
  );
}
