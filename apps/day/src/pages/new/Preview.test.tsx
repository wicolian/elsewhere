// @vitest-environment happy-dom
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { blank, understand } from "../../live/understand";
import { Preview } from "./Preview";

const seen = (text: string) => {
  const { day, open } = understand(text, blank(Date.now()));
  const page = document.createElement("div");
  page.innerHTML = renderToStaticMarkup(<Preview day={day} open={open} />);
  return page.querySelector("summary")!.textContent;
};

it("is only sure of how many events there are when it understood every word", () => {
  expect(seen("standup at 9am, school pickup 3 sharp for Zuzu")).toBe("2 events");
  expect(seen("standup at 9am, school pickup")).toBe("1 event so far, 1 more to sort out");
});
