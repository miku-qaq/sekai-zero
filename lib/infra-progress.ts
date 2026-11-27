export type Reading = "new" | "learning" | "read";
export interface RecordState {
  reading: Reading;
  exercise: boolean;
  lab: boolean;
  mastered: boolean;
  review: boolean;
}
export interface Progress {
  version: 1;
  courses: Record<string, RecordState>;
  papers: Record<string, Reading>;
}
export const blankRecord: RecordState = {
  reading: "new",
  exercise: false,
  lab: false,
  mastered: false,
  review: false,
};
export const emptyProgress = (): Progress => ({ version: 1, courses: {}, papers: {} });
export const progressPrefix = "sekai-infra.v1.";
export const readingStates = ["new", "learning", "read"] as const;
const validId = (id: string) =>
  /^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) && id !== "constructor" && id !== "prototype";
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
function isReading(value: unknown): value is Reading {
  return readingStates.some((state) => state === value);
}
export function decodeProgress(raw: string): Progress {
  if (raw.length > 500_000) throw new Error("文件超出大小限制");
  const value: unknown = JSON.parse(raw);
  if (
    !object(value) ||
    value.version !== 1 ||
    !object(value.courses) ||
    !object(value.papers)
  )
    throw new Error("不支持的进度格式");
  const result = emptyProgress();
  for (const [id, entry] of Object.entries(value.courses)) {
    if (
      !validId(id) ||
      !object(entry) ||
      !isReading(entry.reading) ||
      typeof entry.exercise !== "boolean" ||
      typeof entry.lab !== "boolean" ||
      typeof entry.mastered !== "boolean" ||
      typeof entry.review !== "boolean"
    )
      throw new Error("课程进度字段无效");
    result.courses[id] = {
      reading: entry.reading,
      exercise: entry.exercise,
      lab: entry.lab,
      mastered: entry.mastered,
      review: entry.review,
    };
  }
  for (const [id, reading] of Object.entries(value.papers)) {
    if (!validId(id) || !isReading(reading)) throw new Error("论文进度字段无效");
    result.papers[id] = reading;
  }
  return result;
}

export type ProgressEdit =
  | { kind: "course"; id: string; field: "reading"; value: Reading }
  | {
      kind: "course";
      id: string;
      field: Exclude<keyof RecordState, "reading">;
      value: boolean;
    }
  | { kind: "paper"; id: string; value: Reading }
  | { kind: "import"; value: Progress };

function furthest(a: Reading, b: Reading) {
  return readingStates.indexOf(a) > readingStates.indexOf(b) ? a : b;
}

function applyEdit(state: Progress, edit: ProgressEdit) {
  if (edit.kind === "import") {
    for (const [id, incoming] of Object.entries(edit.value.courses)) {
      const prior = state.courses[id] ?? blankRecord;
      state.courses[id] = {
        reading: furthest(prior.reading, incoming.reading),
        exercise: prior.exercise || incoming.exercise,
        lab: prior.lab || incoming.lab,
        mastered: prior.mastered || incoming.mastered,
        review: prior.review || incoming.review,
      };
    }
    for (const [id, reading] of Object.entries(edit.value.papers))
      state.papers[id] = furthest(state.papers[id] ?? "new", reading);
  } else if (edit.kind === "course") {
    state.courses[edit.id] = {
      ...blankRecord,
      ...state.courses[edit.id],
      [edit.field]: edit.value,
    };
  } else {
    state.papers[edit.id] = edit.value;
  }
}

const entryPrefix = progressPrefix + "entry.";
const legacyKey = progressPrefix + "notebook";

function decodeStoredEdit(key: string, value: unknown): ProgressEdit {
  const [kind, id, field] = key.slice(entryPrefix.length).split(".");
  if (kind === "import") return { kind, value: decodeProgress(JSON.stringify(value)) };
  if (id && validId(id)) {
    if (kind === "paper" && isReading(value)) return { kind, id, value };
    if (kind === "course") {
      if (field === "reading" && isReading(value)) return { kind, id, field, value };
      if (
        (field === "exercise" ||
          field === "lab" ||
          field === "mastered" ||
          field === "review") &&
        typeof value === "boolean"
      )
        return { kind, id, field, value };
    }
  }
  throw new Error("本地进度字段无效");
}

export function loadNotebook(storage: Storage) {
  const legacy = storage.getItem(legacyKey);
  const data = legacy === null ? emptyProgress() : decodeProgress(legacy);
  const entries: { order: number; key: string; edit: ProgressEdit }[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key?.startsWith(entryPrefix)) continue;
    const raw = storage.getItem(key);
    if (raw === null) continue;
    const entry: unknown = JSON.parse(raw);
    if (
      !Array.isArray(entry) ||
      entry.length !== 2 ||
      !Number.isSafeInteger(entry[0]) ||
      entry[0] < 1
    )
      throw new Error("本地进度写入顺序无效");
    entries.push({ order: entry[0], key, edit: decodeStoredEdit(key, entry[1]) });
  }
  // Simultaneous imports and edits with the same logical revision converge in every tab.
  // Apply the merge first so an explicit unchecked field can override it.
  entries.sort(
    (a, b) =>
      a.order - b.order ||
      Number(b.edit.kind === "import") - Number(a.edit.kind === "import") ||
      a.key.localeCompare(b.key),
  );
  for (const { edit } of entries) applyEdit(data, edit);
  return { data, order: entries.at(-1)?.order ?? 0 };
}

export function writeNotebook(storage: Storage, edit: ProgressEdit) {
  const { data, order } = loadNotebook(storage);
  const previous = JSON.stringify(data);
  applyEdit(data, edit);
  const next = JSON.stringify(data);
  if (next === previous) return;
  if (next.length > 500_000) throw new Error("合并后的进度超过大小限制");
  // Each field has its own atomic key. A whole backup is one atomic merge entry.
  // An overwritten field makes all older assignments to that field redundant.
  const path =
    edit.kind === "course"
      ? ["course", edit.id, edit.field]
      : edit.kind === "paper"
        ? ["paper", edit.id]
        : ["import", crypto.getRandomValues(new Uint32Array(4)).join("-")];
  storage.setItem(
    entryPrefix + path.join("."),
    JSON.stringify([order + 1, edit.value]),
  );
}
