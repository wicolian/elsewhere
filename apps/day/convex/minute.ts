/** Which minute of a day it is. The server and the browser both ask here, so that they mean the same one. */
export const minuteOf = (midnight: number, now: number) => Math.floor((now - midnight) / 60_000);
