import { readFileSync, writeFileSync } from "node:fs";
const sprites = JSON.parse(readFileSync("public/toys/sheets.json", "utf8"));
const map = Object.fromEntries(
  [
    "home",
    "work",
    "school",
    "clinic",
    "food",
    "cafe",
    "shop",
    "gym",
    "pool",
    "park",
    "party",
    "airport",
    "station",
    "online",
    "salon",
    "garage",
    "stage",
    "hotel",
    "worship",
    "other",
  ].map((name) => [name, name === "work" ? "office" : name]),
);
map.unknown = "unknown";
writeFileSync("public/toys/places.json", JSON.stringify(map, null, 2) + "\n");
const inventory = Object.entries(sprites).map(([name, s]) => {
  const role = [
    "You, blue cap",
    "Leo, yellow cap",
    "Jo, rose",
    "Dad, green and glasses",
    "Maya, violet",
    "Finn, orange cap",
    "Gia, teal",
  ][Number(name.replace("person", ""))];
  return [
    "| [" + name + "](../public/toys/" + s.file + ")",
    role ?? (name === "office" ? "work" : name in map ? name : "scenery"),
    s.width + " × " + s.height,
    s.frame,
    s.anchor.join(", "),
    s.paint,
    s.plaster,
    s.broken,
    s.light,
    "",
  ]
    .join(" | ")
    .trimEnd();
});
const notes = `# A town in plaster

All dimensions are pixels. Each transparent WebP stacks four square frames vertically. The last four columns are source y offsets, with source x always zero. Draw a frame at three times the requested model unit. Put the anchor at the event's time and the ground surface. Offsets and anchor coordinates are relative to the frame.

The renderer uses Three.js 0.188 geometry and linear mesh normals. A 29 degree orthographic view, large upper left key and 52 ambient light samples give the soft shadows. The aperture mask in frame four can be composited over a darkened model. Some objects have no windows and their mask is transparent.

| Sheet | Use | Image | Frame | Anchor x, y | Paint | Plaster | Broken | Light |
|---|---|---:|---:|---:|---:|---:|---:|---:|
${inventory.join("\n")}

[Machine-readable atlas](../public/toys/sheets.json) and [place mapping](../public/toys/places.json). Use unknown for an unrecognised place, other for the explicit other kind. In the sample the birthday meal uses party and the noodle bar uses cafe.

Run \`pnpm model\` with Node 22, g++ and libwebp development headers installed. [town.mjs](town.mjs) builds the meshes. [bake.cpp](bake.cpp) rasterizes them. [bake.sh](bake.sh) orchestrates the export, one process at a time. Runtime needs only the WebPs.
`;
writeFileSync("model/SPRITES.md", notes);
