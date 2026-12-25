/** A name inside a pattern means itself: "St. Mary's" is not "St" and then anything. */
export const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
