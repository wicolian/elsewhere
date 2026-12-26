import { store } from "virtual:examples";

/** What three agents did to one shop, taken from a run that was recorded. */
export function Unasked() {
  return (
    <table className="shop-preview">
      <caption>“{store.job}”</caption>
      <thead>
        <tr>
          <th scope="col">Customer</th>
          {store.agents.map((name) => (
            <th scope="col" key={name}>
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {store.rows.map((row) => (
          <tr key={row.name}>
            <th scope="row">{row.name}</th>
            {row.did.map((says, i) => (
              <td key={i}>{says ? <span>{says}</span> : "Left alone"}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
