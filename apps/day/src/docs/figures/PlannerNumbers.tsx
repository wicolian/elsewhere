import { Fragment } from "react";
import type { Section } from "../build/sections";
import { REPOSITORY } from "../site";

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

/** Most files come from the same command, and once is enough to say it. Without the code nobody can run it. */
const COMMANDS = REPOSITORY ? [...new Set(RESULTS.map(([, { command }]) => command))] : [];

const ID = "how-good-are-the-plans";
const TITLE = "How good are the plans?";

/** For "On this page" and the find box. They know what is written in a page, and this comes from the files. */
export const planned: Section[] = RESULTS.length
  ? [
      {
        id: ID,
        depth: 2,
        title: TITLE,
        words: RESULTS.flatMap(([, { title, says }]) => [title, ...says]).join(" "),
      },
    ]
  : [];

/** The half about the day planner. While nothing was measured there is nothing to say, not even that. */
export function PlannerNumbers() {
  if (!RESULTS.length) return null;
  return (
    <>
      <h2 id={ID}>
        <a href={`#${ID}`}>{TITLE}</a>
      </h2>
      {RESULTS.map(([file, { title, says, columns, rows }]) => (
        <Fragment key={file}>
          <h3>{title}</h3>
          {says.map((one) => (
            <p key={one}>{one}</p>
          ))}
          <div className="table results" role="region" aria-label={title} tabIndex={0}>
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
        </Fragment>
      ))}
      {COMMANDS.map((command) => (
        <p key={command}>
          Run it yourself: <code>{command}</code>
        </p>
      ))}
    </>
  );
}
