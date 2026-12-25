import { useEffect } from "react";

/** Every page has its own title, and starts at its top. */
export function useTitle(title: string) {
  useEffect(() => {
    document.title = title === "Elsewhere" ? title : `${title} | Elsewhere`;
  }, [title]);
}
