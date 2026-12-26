// A decision table on a page: the rules are read from the top, and the first one that holds answers.
// The rules are written in the rule language of a decision model (jgwill/smcraft, rispecs/85). This reads the part a
// table of a book uses: names, numbers, words in quotes, comparisons, `and`, `or`, `not`, parentheses, `otherwise`.
// Nothing is handed to eval. `format/build.mjs` puts these functions in the format, so the page and the lint agree.

/** `when(values)` says whether a rule holds. A rule it cannot read, or a name with no value, is an error. */
export function readRule(text) {
  const parts = text.match(/"[^"]*"|[<>=!]=|[<>()]|[\w.]+|\S/g) || [];
  let at = 0;
  const take = (one) => (parts[at] === one ? ((at += 1), true) : false);
  const value = () => {
    const part = parts[at++];
    if (/^"/.test(part)) return () => part.slice(1, -1);
    if (/^\d+(\.\d+)?$/.test(part)) return () => Number(part);
    if (!/^[A-Za-z_]\w*(\.yes)?$/.test(part || "") || /^(and|or|not|otherwise)$/.test(part)) throw new Error(`cannot read ${part ?? "the end"} in: ${text}`);
    return (values) => {
      const name = part.replace(/\.yes$/, "");
      if (!Object.hasOwn(values, name)) throw new Error(`${name} has no value in: ${text}`);
      return values[name];
    };
  };
  const SIGNS = { "==": (a, b) => a === b, "!=": (a, b) => a !== b, ">=": (a, b) => a >= b, "<=": (a, b) => a <= b, ">": (a, b) => a > b, "<": (a, b) => a < b };
  const one = () => {
    if (take("not")) { const held = one(); return (values) => !held(values); }
    if (take("(")) { const held = either(); if (!take(")")) throw new Error(`a parenthesis stays open in: ${text}`); return held; }
    const left = value(), sign = SIGNS[parts[at]];
    if (!sign) throw new Error(`a comparison is missing in: ${text}`);
    at += 1;
    const right = value();
    return (values) => {
      const a = left(values), b = right(values);
      if (typeof a !== typeof b) throw new Error(`${JSON.stringify(a)} and ${JSON.stringify(b)} cannot be compared in: ${text}`);
      return sign(a, b);
    };
  };
  const both = () => { const all = [one()]; while (take("and")) all.push(one()); return (values) => all.every((held) => held(values)); };
  const either = () => { const any = [both()]; while (take("or")) any.push(both()); return (values) => any.some((held) => held(values)); };
  if (parts.length === 1 && take("otherwise")) return () => true;
  const rule = either();
  if (at < parts.length) throw new Error(`cannot read ${parts[at]} in: ${text}`);
  return rule;
}

/** What the table answers for the choices given, one index for each fact. `rule` is the place of the rule, from 0. */
export function decide(decision, choices) {
  const values = Object.fromEntries([...decision.bars.map((bar) => [bar.name, bar.value]), ...decision.facts.map((fact, i) => [fact.name, fact.choices[choices[i]].value])]);
  const rule = decision.rules.findIndex((one) => readRule(one.if)(values));
  return { rule, then: decision.rules[rule]?.then };
}
