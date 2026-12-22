/** Line art on a 96 by 104 cover, and the color behind it. */
const ART = {
  atom: { color: 'green', ellipses: true, path: 'M48 42a10 10 0 1 0 0 20 10 10 0 1 0 0-20' },
  lines: { color: 'rust', path: 'M18 30h60M18 44h48M18 58h60M18 72h32' },
  arch: {
    color: 'ochre',
    path: 'M16 80V46a32 32 0 0 1 64 0v34M30 80V48a18 18 0 0 1 36 0v32M10 80h76',
  },
  triangles: { color: 'violet', path: 'M18 78h60L48 24zM33 51h30L48 78z' },
  waves: {
    color: 'teal',
    path: 'M14 36q8.5-12 17 0t17 0 17 0 17 0M14 54q8.5-12 17 0t17 0 17 0 17 0M14 72q8.5-12 17 0t17 0 17 0 17 0',
  },
  rings: {
    color: 'plum',
    path: 'M48 24a28 28 0 1 0 0 56 28 28 0 1 0 0-56M48 38a14 14 0 1 0 0 28 14 14 0 1 0 0-28',
  },
  squares: { color: 'olive', path: 'M20 24h36v36H20zM40 44h36v36H40z' },
  steps: { color: 'slate', path: 'M16 78h16V62h16V46h16V30h16' },
};

/** Subjects whose name suggests a picture. */
const BY_NAME = [
  [/math|algebra|geometry|calculus|statistic/i, ART.triangles],
  [/science|biology|chemistry|physics/i, ART.atom],
  [/history|social|civics|araling/i, ART.arch],
  [/english|filipino|language|literature|reading|writing/i, ART.lines],
];
const OTHERS = [ART.waves, ART.rings, ART.squares, ART.steps];

/** Cover for a subject. The same name always gets the same one, on every device. */
export function subjectTheme(name = '') {
  const known = BY_NAME.find(([pattern]) => pattern.test(name));
  if (known) return known[1];
  let hash = 0;
  for (const char of name.toLowerCase()) hash = (hash * 31 + char.codePointAt(0)) >>> 0;
  return OTHERS[hash % OTHERS.length];
}
