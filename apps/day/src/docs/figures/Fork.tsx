/** A road that leaves the road and comes back, and one that ends. It is the mark of the site, with words on it. */
export function Fork() {
  return (
    <svg className="roads" viewBox="0 0 560 214" role="img" aria-labelledby="fork-says">
      <title id="fork-says">
        Your app is a road. A world leaves it when you open it, runs beside it, and joins it again when you
        merge. Another world leaves it and ends: it was thrown away.
      </title>
      <path className="copy" d="M104 160C158 160 134 60 192 60H316C374 60 350 160 404 160" />
      <path className="copy ended" d="M412 160C462 160 440 100 494 100H532" />
      <path className="yours" d="M0 160H560" />
      <text x="254" y="36" textAnchor="middle">
        A world
      </text>
      <text x="560" y="76" textAnchor="end">
        Thrown away
      </text>
      <text x="560" y="204" textAnchor="end">
        Your app
      </text>
      <text className="does" x="150" y="204" textAnchor="middle">
        open
      </text>
      <text className="does" x="382" y="204" textAnchor="middle">
        merge
      </text>
    </svg>
  );
}
