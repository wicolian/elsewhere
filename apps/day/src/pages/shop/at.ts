import styles from "./shop.module.css";

/** Buttons that the whole site has. */
const SHARED = ["go", "secondary"];

/** The names of this page's own styles, as the build calls them. */
export const at = (names: string) =>
  names
    .split(" ")
    .map((name) => (SHARED.includes(name) ? name : styles[name]))
    .filter(Boolean)
    .join(" ");
