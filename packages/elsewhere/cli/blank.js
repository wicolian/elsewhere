/**
 * The same code with spaces in place of comments and of what is inside strings, so a search only finds real code. Every
 * character stays where it was, and so does every line.
 *
 * @param {string} source
 */
export function blank(source) {
  let out = "";
  /** Open `${` brackets of template strings, each with how many `{` were opened inside it. @type {number[]} */
  const templates = [];
  let i = 0;
  const keep = (n = 1) => void ((out += source.slice(i, i + n)), (i += n));
  const hide = (/** @type {number} */ to) =>
    void ((out += source.slice(i, to).replace(/[^\n]/g, " ")), (i = to));
  /** Where a string that ends with `quote` ends. */
  const endOf = (/** @type {string} */ quote) => {
    let at = i;
    while (at < source.length && source[at] !== quote && !(quote === "`" && source.startsWith("${", at)))
      at += source[at] === "\\" ? 2 : 1;
    return Math.min(at, source.length);
  };
  const template = () => {
    hide(endOf("`"));
    if (source[i] === "`") keep();
    else if (i < source.length) {
      keep(2);
      templates.push(0);
    }
  };

  while (i < source.length) {
    const c = source[i];
    const inTemplate = templates.length - 1;
    if (source.startsWith("//", i)) hide(until(source, "\n", i));
    else if (source.startsWith("/*", i)) hide(until(source, "*/", i + 2) + 2);
    else if (c === '"' || c === "'") {
      keep();
      hide(endOf(c));
      keep();
    } else if (c === "`") {
      keep();
      template();
    } else if (c === "/" && /(?:^|[(,=:[!&|?{};\n]|\breturn)\s*$/.test(out.slice(-20))) {
      hide(endOfRegExp(source, i));
    } else if (c === "}" && templates[inTemplate] === 0) {
      templates.pop();
      keep();
      template();
    } else {
      if (inTemplate >= 0 && c === "{") templates[inTemplate]++;
      if (inTemplate >= 0 && c === "}") templates[inTemplate]--;
      keep();
    }
  }
  return out;
}

/** @param {string} source @param {string} what @param {number} from */
function until(source, what, from) {
  const at = source.indexOf(what, from);
  return at < 0 ? source.length : at;
}

/** @param {string} source @param {number} at */
function endOfRegExp(source, at) {
  let inSet = false;
  for (let i = at + 1; i < source.length && source[i] !== "\n"; i++) {
    if (source[i] === "\\") i++;
    else if (source[i] === "[") inSet = true;
    else if (source[i] === "]") inSet = false;
    else if (source[i] === "/" && !inSet) return i + 1;
  }
  return at + 1; // a division after all
}
