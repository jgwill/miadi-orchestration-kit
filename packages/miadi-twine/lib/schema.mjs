// The part of JSON Schema that companion.schema.json uses. No dependency, so a host needs nothing more.
const typeOf = (v) => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v);

export function validate(schema, value, root = schema, at = "") {
  const say = (message) => [`${at || "the file"}: ${message}`], out = [];
  if (schema.$ref) return validate(root.$defs[schema.$ref.replace("#/$defs/", "")], value, root, at);
  const type = typeOf(value);
  if (schema.type && type !== schema.type && !(schema.type === "integer" && Number.isInteger(value))) return say(`expected ${schema.type}, found ${type}`);
  if ("const" in schema && value !== schema.const) out.push(...say(`expected ${JSON.stringify(schema.const)}, found ${JSON.stringify(value)}`));
  if (schema.enum && !schema.enum.includes(value)) out.push(...say(`expected one of ${schema.enum.join(", ")}, found ${JSON.stringify(value)}`));
  if (type === "string" && schema.pattern && !new RegExp(schema.pattern, "u").test(value)) out.push(...say(`${JSON.stringify(value.slice(0, 80))} has not the form ${schema.pattern}`));
  if (type === "number") {
    if (value < schema.minimum) out.push(...say(`${value} is less than ${schema.minimum}`));
    if (value <= schema.exclusiveMinimum) out.push(...say(`${value} is not more than ${schema.exclusiveMinimum}`));
  }
  if (type === "array") {
    if (value.length < (schema.minItems ?? 0)) out.push(...say(`needs at least ${schema.minItems}`));
    if (schema.uniqueItems && new Set(value.map((v) => JSON.stringify(v))).size !== value.length) out.push(...say("holds the same thing twice"));
    if (schema.items) value.forEach((v, i) => out.push(...validate(schema.items, v, root, `${at}[${v?.id ?? i}]`)));
  }
  if (type === "object") {
    for (const key of schema.required ?? []) if (!(key in value)) out.push(...say(`"${key}" is missing`));
    for (const [key, v] of Object.entries(value)) {
      const known = schema.properties?.[key];
      if (known) out.push(...validate(known, v, root, at ? `${at}.${key}` : key));
      else if (schema.additionalProperties === false) out.push(...say(`"${key}" is not a field`));
    }
  }
  if (schema.oneOf) {
    const tried = schema.oneOf.map((s) => validate(s, value, root, at));
    if (tried.filter((t) => !t.length).length !== 1) out.push(...tried.sort((a, b) => a.length - b.length)[0]);
  }
  if (schema.if && !validate(schema.if, value, root, at).length && schema.then) out.push(...validate(schema.then, value, root, at));
  return out;
}
