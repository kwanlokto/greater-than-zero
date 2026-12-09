import fs from 'node:fs';
import path from 'node:path';

// docs/user-flows.md names every screen and draws every way between them.
// This checks it against the app, so the map can't quietly fall behind: see
// problemsWith for what counts as disagreeing. Going back isn't checked, nor
// is a second way between two screens the map already connects.

// The app's source files by path from the repository root, tests left out.
type Sources = Map<string, string>;

const root = path.join(__dirname, '..');

// A file as git keeps it, each line ending in a newline alone. On Windows git
// can check files out with a carriage return before it, which the map's rows
// and diagram lines would otherwise end with.
function textOf(file: string) {
  return fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
}

function readSources(): Sources {
  const sources: Sources = new Map();
  const read = (folder: string) => {
    for (const entry of fs.readdirSync(path.join(root, folder), { withFileTypes: true })) {
      const file = `${folder}/${entry.name}`;
      if (entry.isDirectory()) read(file);
      else if (/\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file)) {
        sources.set(file, textOf(file));
      }
    }
  };
  read('src');
  return sources;
}

const isLayout = (file: string) => file.endsWith('/_layout.tsx');

// The route expo-router gives a file: src/app/(tabs)/index.tsx is "/",
// src/app/workout/[id].tsx is "/workout/[id]".
function routeOf(file: string) {
  const parts = file
    .replace(/^src\/app\//, '')
    .replace(/\.tsx$/, '')
    .split('/')
    .filter(part => !part.startsWith('('));
  if (parts.at(-1) === 'index') parts.pop();
  return `/${parts.join('/')}`;
}

type Screen = { id: string; route: string | undefined; file: string };

// The Screens and Dialogs tables: | S05 | Today tab | `/` | `src/app/…` |
function tablesOf(map: string, problems: string[]) {
  const screens: Screen[] = [];
  const dialogs: string[] = [];
  for (const row of map.split('\n').filter(line => /^\| [SD]\d/.test(line))) {
    const screen = /^\| (S\d\d) \| [^|]+ \| ([^|]+) \| `([^`]+)` \|$/.exec(row);
    const dialog = /^\| (D\d\d) \| [^|]+ \| [^|]+ \| [^|]+ \|$/.exec(row);
    if (screen) {
      const [, id, route, file] = screen;
      screens.push({ id, route: /^`([^`]+)`/.exec(route)?.[1], file });
    } else if (dialog) dialogs.push(dialog[1]);
    else problems.push(`Can't read the table row: ${row}`);
  }
  return { screens, dialogs };
}

// A screen, a dialog, the tabs as one, or "back", with the label it's drawn
// with where it has one: S05["S05 Today"], D01{{"D01 Finish workout?"}}.
const node = String.raw`(S\d\d|D\d\d|tabs|back)(\["[^"]+"\]|\{\{"[^"]+"\}\}|\(\["[^"]+"\]\))?`;
const nodeLine = new RegExp(`^${node}$`);
const edgeLine = new RegExp(String.raw`^${node} (?:-->|-\.->)\|[^|]+\| ${node}$`);

// Whether a node's label is the kind its ID takes, and starts with that ID.
function labelFits(id: string, label: string | undefined) {
  if (label === undefined) return true;
  if (id === 'tabs') return false;
  if (id === 'back') return label === '(["back"])';
  const [open, close] = id.startsWith('S') ? ['["', '"]'] : ['{{"', '"}}'];
  return label.startsWith(`${open}${id} `) && label.endsWith(close);
}

// Every diagram, as the IDs drawn and the ways drawn between them. A way from
// the tabs is a way from each of them.
function diagramsOf(map: string, problems: string[]) {
  const drawn = new Set<string>();
  const ways: [from: string, to: string][] = [];
  const tabs: string[] = [];
  for (const [, diagram] of map.matchAll(/```mermaid\n([\s\S]*?)```/g)) {
    let inTabs = false;
    for (const line of diagram.trim().split('\n').map(each => each.trim())) {
      const declared = nodeLine.exec(line);
      const edge = edgeLine.exec(line);
      if (/^flowchart (LR|TD)$/.test(line)) continue;
      if (/^subgraph tabs\["[^"]+"\]$/.test(line)) inTabs = true;
      else if (line === 'end' && inTabs) inTabs = false;
      else if (declared && inTabs && declared[2] && labelFits(declared[1], declared[2])) {
        drawn.add(declared[1]);
        tabs.push(declared[1]);
      } else if (edge && !inTabs && labelFits(edge[1], edge[2]) && labelFits(edge[3], edge[4])) {
        ways.push([edge[1], edge[3]]);
      } else problems.push(`Can't read the diagram line: ${line}`);
    }
  }
  const expanded = ways.flatMap(([from, to]) =>
    (from === 'tabs' ? tabs : [from]).flatMap(start =>
      (to === 'tabs' ? tabs : [to]).map(end => [start, end]),
    ),
  );
  const next = new Map<string, Set<string>>();
  for (const [from, to] of expanded) {
    if (from === 'back') problems.push(`"back" goes on to ${to}, and it can't go anywhere.`);
    for (const id of [from, to]) if (id !== 'back') drawn.add(id);
    if (to !== 'back') next.set(from, (next.get(from) ?? new Set()).add(to));
  }
  return { drawn, next };
}

// Whether the map draws a way from one screen to another: a line between
// them, or lines that pass only through dialogs.
function connects(next: Map<string, Set<string>>, from: string, to: string) {
  const seen = new Set([from]);
  const queue = [from];
  for (let at = queue.shift(); at !== undefined; at = queue.shift()) {
    for (const reached of next.get(at) ?? []) {
      if (reached === to) return true;
      if (!reached.startsWith('D') || seen.has(reached)) continue;
      seen.add(reached);
      queue.push(reached);
    }
  }
  return false;
}

// A file under src/app and every module outside it that it imports, directly
// or through another: where the navigation a screen does can be written.
function modulesOf(file: string, sources: Sources) {
  const found = new Set([file]);
  for (const at of found) {
    for (const [, name] of sources.get(at)!.matchAll(/from '(@\/[^']+|\.{1,2}\/[^']+)'/g)) {
      const base = name.startsWith('@/')
        ? `src/${name.slice(2)}`
        : path.posix.join(path.posix.dirname(at), name);
      const module = [`${base}.ts`, `${base}.tsx`].find(candidate => sources.has(candidate));
      if (module && !module.startsWith('src/app/')) found.add(module);
    }
  }
  return [...found];
}

// Each call that goes to a screen, whole: router.navigate('/settings').
function navigationsIn(source: string) {
  return [...source.matchAll(/router\.(?:navigate|push|replace|dismissTo)\(/g)].map(call => {
    let end = call.index + call[0].length;
    for (let depth = 1; depth > 0 && end < source.length; end++) {
      if (source[end] === '(') depth++;
      if (source[end] === ')') depth--;
    }
    return source.slice(call.index, end);
  });
}

// Ways the app goes that the map draws as part of another line. Repeating a
// Workout from S11 closes History's screens onto Today before the new Workout
// opens over it, which the map draws as S11 → S09, "opens over S05". Starting
// a Category from S43 does the same, drawn as S43 → S09.
const drawnAsPartOfAnother = [
  ['S11', 'S05'],
  ['S43', 'S05'],
];

// Every way the map and the app disagree, in words. None when they agree.
function problemsWith(map: string, sources: Sources): string[] {
  const problems: string[] = [];
  const { screens, dialogs } = tablesOf(map, problems);
  const { drawn, next } = diagramsOf(map, problems);
  const appFiles = [...sources.keys()].filter(file => file.startsWith('src/app/')).sort();

  // A route file has no screen ID, or an ID names no file.
  for (const file of appFiles) {
    if (!isLayout(file) && !screens.some(screen => screen.file === file)) {
      problems.push(`${file} has no screen ID.`);
    }
  }
  for (const { id, route, file } of screens) {
    if (!sources.has(file)) problems.push(`${id} names ${file}, which isn't there.`);
    else if (route === undefined ? !isLayout(file) : route !== routeOf(file)) {
      problems.push(`${id} gives ${file} the route ${route}, and it's ${routeOf(file)}.`);
    }
  }

  // A layout registers a screen name that isn't a route beside it.
  for (const layout of appFiles.filter(isLayout)) {
    const folder = path.posix.dirname(layout);
    for (const [, name] of sources.get(layout)!.matchAll(/\.Screen\s+name="([^"]+)"/g)) {
      const route = [`${folder}/${name}.tsx`, `${folder}/${name}/_layout.tsx`];
      if (!route.some(file => sources.has(file))) {
        problems.push(`${layout} registers "${name}", which isn't a route.`);
      }
    }
  }

  // An ID is listed but not drawn, or drawn but not listed.
  const listed = [...screens.map(screen => screen.id), ...dialogs];
  for (const id of listed) if (!drawn.has(id)) problems.push(`${id} is listed but not drawn.`);
  for (const id of drawn) if (!listed.includes(id)) problems.push(`${id} is drawn but not listed.`);

  // A screen navigates to a route the map doesn't connect it to. A file that
  // is several screens (the root layout, the tabs' layout, onboarding) needs
  // only one of them connected.
  const screensOf = (file: string) => {
    const own = screens.filter(screen => screen.file === file);
    const folder = path.posix.dirname(file);
    const beside = screens.filter(screen => path.posix.dirname(screen.file) === folder);
    return (own.length > 0 || !isLayout(file) ? own : beside).map(screen => screen.id);
  };
  for (const file of appFiles) {
    const from = screensOf(file);
    const calls = modulesOf(file, sources).flatMap(module => navigationsIn(sources.get(module)!));
    for (const call of calls) {
      const routes = [...call.matchAll(/'(\/[^']*)'/g)].map(([, route]) => route);
      if (routes.length === 0) {
        problems.push(`${file} goes somewhere the map can't follow: ${call}`);
      }
      for (const route of routes) {
        const to = screens.filter(screen => screen.route === route).map(screen => screen.id);
        const connected = from.some(start =>
          to.some(
            end =>
              start === end ||
              connects(next, start, end) ||
              drawnAsPartOfAnother.some(([a, b]) => a === start && b === end),
          ),
        );
        if (to.length === 0) problems.push(`${file} goes to ${route}, which isn't a screen.`);
        else if (!connected) {
          problems.push(`${file} (${from}) goes to ${route} (${to}), and the map doesn't.`);
        }
      }
    }
  }

  return [...new Set(problems)];
}

const realMap = textOf('docs/user-flows.md');
const realSources = readSources();

// The map or a source file with one piece of it changed.
function changed(text: string, from: string, to: string) {
  expect(text).toContain(from);
  return text.replace(from, to);
}

function sourcesWith(file: string, source: string): Sources {
  return new Map(realSources).set(file, source);
}

const weighIns = 'src/app/weigh-ins.tsx';
const rootLayout = 'src/app/_layout.tsx';

describe('The flow map', () => {
  it('agrees with the app', () => {
    expect(problemsWith(realMap, realSources)).toEqual([]);
  });

  it('is behind when a route file has no screen ID', () => {
    const sources = sourcesWith('src/app/stats.tsx', '');

    expect(problemsWith(realMap, sources)).toEqual(['src/app/stats.tsx has no screen ID.']);
  });

  it("is behind when a screen's file is gone, or has another route", () => {
    const gone = new Map(realSources);
    gone.delete(weighIns);
    const moved = changed(realMap, '| `/weigh-ins` |', '| `/weigh-in` |');

    expect(problemsWith(realMap, gone)).toContain(`S23 names ${weighIns}, which isn't there.`);
    expect(problemsWith(moved, realSources)).toContain(
      `S23 gives ${weighIns} the route /weigh-in, and it's /weigh-ins.`,
    );
  });

  it("is behind when a registered screen name isn't a route", () => {
    const layout = changed(realSources.get(rootLayout)!, 'name="weigh-ins"', 'name="weigh-in"');

    expect(problemsWith(realMap, sourcesWith(rootLayout, layout))).toEqual([
      `${rootLayout} registers "weigh-in", which isn't a route.`,
    ]);
  });

  it('is behind when a screen is listed but not drawn', () => {
    const row = '| S23 | Weigh-ins | `/weigh-ins` | `src/app/weigh-ins.tsx` |';
    const added = '| S46 | Stats | `/stats` | `src/app/stats.tsx` |';
    const map = changed(realMap, row, `${row}\n${added}`);

    expect(problemsWith(map, sourcesWith('src/app/stats.tsx', ''))).toEqual([
      'S46 is listed but not drawn.',
    ]);
  });

  it('is behind when a screen is drawn but not listed, as a retired one is', () => {
    const map = changed(
      realMap,
      'S08 -->|All weigh-ins| S23["S23 Weigh-ins"]',
      'S08 -->|All weigh-ins| S23["S23 Weigh-ins"]\n  S08 -->|a Target| S30["S30 Target"]',
    );

    expect(problemsWith(map, realSources)).toEqual(['S30 is drawn but not listed.']);
  });

  it("is refused when a diagram line isn't one it can read", () => {
    const unlabelled = changed(realMap, 'S08 -->|All weigh-ins| S23["S23', 'S08 --> S23["S23');
    const mislabelled = changed(realMap, 'S23["S23 Weigh-ins"]', 'S23["S24 Settings"]');

    expect(problemsWith(unlabelled, realSources)).toContain(
      'Can\'t read the diagram line: S08 --> S23["S23 Weigh-ins"]',
    );
    expect(problemsWith(mislabelled, realSources)).toContain(
      'Can\'t read the diagram line: S05 -->|All weigh-ins| S23["S24 Settings"]',
    );
  });

  it("is behind when a screen goes where the map doesn't", () => {
    const source = `${realSources.get(weighIns)}\nrouter.navigate('/settings');`;

    expect(problemsWith(realMap, sourcesWith(weighIns, source))).toEqual([
      `${weighIns} (S23) goes to /settings (S24), and the map doesn't.`,
    ]);
  });

  it('follows a screen through the modules it imports, and through dialogs', () => {
    // The Exercise card, on S09, S11 and S41, opens S37 from the Exercise
    // actions sheet, D06. On S09 the go-heavier chip opens it too.
    const chip = '  S09 -->|the Ready to go heavier chip| S37\n';
    const sheet =
      '  D06 -->|Rest and rep range| S37["S37 Edit exercise"]\n' +
      '  D06 -->|Add note or Edit note| S37\n';
    const throughSheet = changed(realMap, chip, '');
    const noWay = changed(throughSheet, sheet, '');

    expect(problemsWith(throughSheet, realSources)).toEqual([]);
    expect(problemsWith(noWay, realSources)).toEqual([
      "src/app/workout/[id].tsx (S11) goes to /exercises/[id] (S37), and the map doesn't.",
      "src/app/workout/index.tsx (S09) goes to /exercises/[id] (S37), and the map doesn't.",
      "src/app/workout/overview.tsx (S41) goes to /exercises/[id] (S37), and the map doesn't.",
    ]);
  });

  it("is refused when a screen goes somewhere it can't follow", () => {
    const added = "router.push(somewhere);\nrouter.push('/nowhere');";
    const source = `${realSources.get(weighIns)}\n${added}`;

    expect(problemsWith(realMap, sourcesWith(weighIns, source))).toEqual([
      `${weighIns} goes somewhere the map can't follow: router.push(somewhere)`,
      `${weighIns} goes to /nowhere, which isn't a screen.`,
    ]);
  });
});
