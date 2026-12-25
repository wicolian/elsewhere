import { useMemo } from "react";
import { encode } from "uqr";

/** A link as a square a phone's camera can read. */
export function Code({ says, label }: { says: string; label: string }) {
  const { size, dark } = useMemo(() => {
    const { size, data } = encode(says, { ecc: "M", border: 3 });
    const dark = data.flatMap((row, y) => row.flatMap((on, x) => (on ? `M${x} ${y}h1v1h-1z` : [])));
    return { size, dark: dark.join("") };
  }, [says]);
  return (
    <svg className="code-square" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label}>
      <path d={dark} shapeRendering="crispEdges" />
    </svg>
  );
}
