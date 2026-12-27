import { TEMPERS } from "day-rules";
import jobs from "./jobs.json";

const number = (value: number) => value.toLocaleString("en-US");
const money = (value: number) => `$${value.toFixed(2)}`;
const films = jobs.films;
export function receipt(path: string) {
  const job = films[path as keyof typeof films];
  return (
    job &&
    `${job.length.toFixed(1)} seconds of film. Hedra took ${Math.round(job.wait)} seconds and charged ${money(job.usd)}.`
  );
}

function label(path: string) {
  const [folder, file] = path.split("/") as [string, string];
  const [name, line] = file.split("-") as [string, string?];
  if (folder !== "talk") {
    const planner = TEMPERS.find(({ key }) => key === name)!.name;
    return line ? `${planner}, line ${line}` : planner;
  }
  if (name === "show") return `Dad, ${line}`;
  if (name === "you") return "Example message";
  if (name === "school") return "Leo’s school";
  return `${name[0]!.toUpperCase()}${name.slice(1)}, ${line}`;
}

function Totals({ rows }: { rows: Record<string, { jobs: number; usd: number }> }) {
  return (
    <table>
      <thead>
        <tr>
          <th>Work</th>
          <th>Jobs</th>
          <th>Cost</th>
        </tr>
      </thead>
      <tbody>
        {Object.entries(rows).map(([name, row]) => (
          <tr key={name}>
            <th scope="row">{name}</th>
            <td>{number(row.jobs)}</td>
            <td>{money(row.usd)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Bill() {
  const { account, project, excluded, kept, cut, models, messages } = jobs;
  const example = messages[0]!;
  return (
    <section className="toy-bill" id="cost">
      <h2>What it cost</h2>
      <p>
        Hedra charged {money(kept.usd)} for the {kept.jobs} films we kept. Playing them again is free. The{" "}
        {cut.jobs} takes we cut cost another {money(cut.usd)}, and {messages.length} films of typed messages{" "}
        {money(models["hedra-avatar"].usd - kept.usd - cut.usd)}.
      </p>
      <Totals
        rows={{
          Films: models["hedra-avatar"],
          Pictures: jobs.pictures,
          Voices: models["elevenlabs-flash-v2"],
          Text: jobs.text,
          Total: project,
        }}
      />
      <small>
        Hedra’s job log from 26 to 27 December 2026, through 14:42 UTC. Of {number(account.jobs)} jobs costing{" "}
        {money(account.usd)}, we left out one unrelated film ({money(excluded.usd)}). This excludes voices
        bought directly from ElevenLabs.
      </small>
      <details>
        <summary>Price and time for all {kept.jobs} films</summary>
        <p>
          Wait runs from the creation of the Hedra job to its completion. We matched each request by its
          prompt and checked the job number or fee where we had it. We couldn’t tell Lena’s and Omar’s two
          “no” jobs apart. Both count in the total.
        </p>
        <table className="toy-list">
          <thead>
            <tr>
              <th>Take</th>
              <th>Film</th>
              <th>Wait</th>
              <th>Cost</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(films).map(([path, job]) => (
              <tr key={path}>
                <th scope="row">{label(path)}</th>
                {job ? (
                  <>
                    <td>{job.length}s</td>
                    <td>{Math.round(job.wait)}s</td>
                    <td>{money(job.usd)}</td>
                  </>
                ) : (
                  <td colSpan={3}>No single match</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      <details>
        <summary>Which models we used</summary>
        <p>Two planners use DeepSeek. The text count also includes our model trials.</p>
        <Totals rows={models} />
      </details>
      <h3>A film of your own message</h3>
      <p>
        A toy can read your message on film. Our last one ran for {example.length} seconds, cost{" "}
        {money(example.usd)} and took {Math.round(example.wait)} seconds from asking for the voice to
        finishing the film.
      </p>
      <details>
        <summary>Cost and time for all five messages</summary>
        <p>
          Each pairs an ElevenLabs Flash voice with the Hedra Avatar job that followed it within five seconds.
          The lengths match to one frame. The cost includes both.
        </p>
        <table>
          <thead>
            <tr>
              <th>Film</th>
              <th>Wait</th>
              <th>Cost</th>
            </tr>
          </thead>
          <tbody>
            {messages.map(({ length, wait, usd }) => (
              <tr key={wait}>
                <th scope="row">{length}s</th>
                <td>{Math.round(wait)}s</td>
                <td>{money(usd)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}
