// The first thing to press for whoever has only a moment: their own words, said by a toy. It is drawn into the page while the site is
// built, so nothing in here may need a browser.
import { faceOf } from "./faces";

export const Sign = ({ press }: { press?(): void }) => (
  <button type="button" className="toy-sign" onClick={press}>
    <img src={faceOf("blue")} alt="" width="44" height="44" />
    <img src={faceOf("pink")} alt="" width="44" height="44" />
    Send a toy to a friend
  </button>
);
