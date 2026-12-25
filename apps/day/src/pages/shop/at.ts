import styles from "./shop.module.css";

/** The names of this page's own styles. A name that is not among them is one of the whole site, like `go`. */
export const at = (names: string) =>
  names
    .split(" ")
    .map((name) => styles[name] ?? name)
    .join(" ");
