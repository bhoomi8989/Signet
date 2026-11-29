export function neutralizeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  const needsPrefix = /^[=+\-@\t\r]/.test(str);
  const safe = needsPrefix ? `'${str}` : str;
  const escaped = safe.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function toCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const headerLine = headers.map(neutralizeCsvCell).join(',');
  const bodyLines = rows.map((row) => row.map(neutralizeCsvCell).join(','));
  return [headerLine, ...bodyLines].join('\n');
}
