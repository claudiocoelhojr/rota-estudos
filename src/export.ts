export function encodeCsv(data: Record<string, unknown>) {
  const rows = Object.entries(data).flatMap(([table, contents]) => {
    if (!Array.isArray(contents)) return [{ ...{ value: contents }, dataset: table }];
    return contents.map((row: Record<string, unknown>) => ({ ...row, dataset: table }));
  });
  const keys = ['dataset', ...new Set(rows.flatMap(row => Object.keys(row).filter(key => key !== 'dataset')))];
  return [keys.map(csvCell).join(';'), ...rows.map(row => keys.map(key => csvCell((row as Record<string, unknown>)[key])).join(';'))].join('\r\n');
}

function csvCell(value: unknown): string {
  if (value == null) return '';
  const plain = typeof value === 'object' ? JSON.stringify(value) : String(value);
  const safe = typeof value === 'string' && /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(plain) ? "'" + plain : plain;
  return '"' + safe.replaceAll('"', '""') + '"';
}
