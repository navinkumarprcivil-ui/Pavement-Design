// IITPAVE prints fixed-width columns. Negative results may touch the preceding number.
export const columns = ['SigmaZ', 'SigmaT', 'SigmaR', 'TaoRZ', 'DispZ', 'epZ', 'epT', 'epR'];

export function targets(c) {
  return c.points.map((p) => {
    const vertical = c.id === 'construction' || (c.id === 'standard' && p.z === c.points.at(-1).z);
    const names =
      c.id === 'subgrade'
        ? ['DispZ']
        : vertical
          ? ['epZ']
          : ['damage', 'ctbConstruction'].includes(c.id)
            ? ['SigmaT', 'SigmaR']
            : ['epT', 'epR'];
    return { z: p.z, r: p.r, lower: vertical, names };
  });
}

export function parseOutput(c, text) {
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    const start = line.match(/^\s*(\d+(?:\.\d+)?)(L?)\s+(\d+(?:\.\d+)?)/i);
    if (!start) continue;
    const values = line.slice(start[0].length).match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:[ED][+-]?\d+)?/gi);
    if (values?.length !== 8) continue;
    rows.push({ z: +start[1], lower: !!start[2], r: +start[3], values });
  }
  const matches = targets(c).map((t) => {
    const found = rows.filter((x) => x.z === t.z && x.r === t.r && x.lower === t.lower);
    if (found.length !== 1)
      throw Error(
        'Expected one row for Z = ' +
          t.z +
          (t.lower ? 'L' : '') +
          ', R = ' +
          t.r +
          '. Paste one complete run.',
      );
    return { ...t, values: found[0].values };
  });
  const best = {};
  for (const m of matches)
    for (const name of m.names) {
      const value = Number(m.values[columns.indexOf(name)].replace(/d/i, 'E'));
      if (!Number.isFinite(value)) throw Error('Invalid numeric result.');
      const key = name === 'epZ' ? 'vertical' : name === 'DispZ' ? 'disp' : 'horizontal';
      if (
        !best[key] ||
        (key === 'vertical' ? Math.abs(value) > Math.abs(best[key].value) : value > best[key].value)
      )
        best[key] = { value, name, row: m };
    }
  return { matches, best };
}

// Strain fields accept either sign. Keep direction when selecting the tensile
// component of a raw output table, then compare the entered magnitude.
export function readStrain(text) {
  const normalized = String(text).trim().replace(/−/g, '-').replace(/[dD]/g, 'E');
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(normalized)) return null;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

export function microstrain(raw) {
  if (!Number.isFinite(raw) || Math.abs(raw) >= 1 || raw === 0) return null;
  return Math.abs(raw) * 1e6;
}
