// JSON, удобный для git diff: каждый элемент массивов games/nicks — отдельной строкой.
export function stringifyData(obj) {
  const parts = Object.entries(obj).map(([k, v]) => {
    if (Array.isArray(v)) return `${JSON.stringify(k)}: [\n${v.map((x) => '  ' + JSON.stringify(x)).join(',\n')}\n]`;
    if (v && typeof v === 'object')
      return `${JSON.stringify(k)}: {\n${Object.entries(v)
        .map(([a, b]) => '  ' + JSON.stringify(a) + ': ' + JSON.stringify(b))
        .join(',\n')}\n}`;
    return `${JSON.stringify(k)}: ${JSON.stringify(v)}`;
  });
  return '{\n' + parts.join(',\n') + '\n}\n';
}
