import { execFile } from "node:child_process";
import http from "node:http";
import { join } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const MAX_SELECTION_CHARS = 100;
const MAX_DEFINITION_CHARS = 6000;
const MAX_SENSES = 40;
const TRIM_PUNCTUATION = /^[.,;:!?…"'“”‘’()[\]{}]+|[.,;:!?…"'“”‘’()[\]{}]+$/g;

type DictionaryEntry = {
  definition: string;
  dictionary: string;
};

type DictionaryInfo = {
  name: string;
  words: number;
};

function normalizeSelection(value: unknown): string {
  return typeof value === "string"
    ? value
        .replace(/\s+/g, " ")
        .trim()
        .replace(TRIM_PUNCTUATION, "")
        .trim()
        .slice(0, MAX_SELECTION_CHARS)
    : "";
}

function stripMarkup(value: unknown): string {
  return String(value ?? "")
    .replace(/<\/(?:li|div|ol|ul)>/gi, "; ")
    .replace(/<br\s*\/?>/gi, "; ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#(?:39|x27);/gi, "'")
    .replace(/&#(\d+);/g, (_match, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_match, code) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/\s+/g, " ")
    .replace(/(?:;\s*){2,}/g, "; ")
    .replace(/(?:;\s*)+$/, "")
    .trim();
}

function readDictionaryEntry(stdout: string): DictionaryEntry | null {
  try {
    const entries = JSON.parse(stdout) as Array<{ definition?: unknown; dict?: unknown }>;
    if (!Array.isArray(entries)) return null;
    const definition = entries
      .map((entry) => stripMarkup(entry?.definition))
      .filter(Boolean)
      .join(" ");
    if (!definition) return null;
    const names = [
      ...new Set(
        entries
          .map((entry) => (typeof entry?.dict === "string" ? entry.dict : ""))
          .filter(Boolean),
      ),
    ];
    return {
      definition: definition.slice(0, MAX_DEFINITION_CHARS),
      dictionary: names.join(" · "),
    };
  } catch {
    return null;
  }
}

function splitSenses(definition: string): string[] {
  return definition
    .split(/;\s+/)
    .map((sense) => sense.trim())
    .filter(Boolean)
    .slice(0, MAX_SENSES);
}

type LookupResult =
  | { ok: true; word: string; found: true; dictionary: string; definition: string; senses: string[] }
  | { ok: true; word: string; found: false; reason: "not-found" | "sdcv-missing" | "lookup-failed"; message?: string }
  | { ok: false; word?: string; reason: "bad-request"; message: string };

type ServiceOptions = {
  dictionaryDir: string;
  sdcvPath: string;
};

function optionsFromQuery(url: URL): ServiceOptions {
  return {
    dictionaryDir: (url.searchParams.get("dir") ?? "").trim().slice(0, 2000),
    sdcvPath: (url.searchParams.get("sdcv") ?? "").trim().slice(0, 2000),
  };
}

function expandHome(value: string): string {
  if (value === "~") return process.env.HOME || process.env.USERPROFILE || value;
  if (value.startsWith("~/") || value.startsWith("~\\")) {
    const home = process.env.HOME || process.env.USERPROFILE;
    return home ? join(home, value.slice(2)) : value;
  }
  return value;
}

function sdcvInvocation(options: ServiceOptions): { command: string; baseArgs: string[] } {
  const configured = options.sdcvPath.trim();
  const command = configured
    ? expandHome(configured)
    : process.platform === "win32"
      ? "sdcv.exe"
      : "sdcv";
  const baseArgs: string[] = [];
  const dictionaryDir = options.dictionaryDir.trim();
  if (dictionaryDir) baseArgs.push("-2", expandHome(dictionaryDir));
  return { command, baseArgs };
}

let dictionaryCache: { key: string; at: number; items: DictionaryInfo[] } | null = null;

async function listDictionaries(settings: ServiceOptions): Promise<DictionaryInfo[]> {
  const invocation = sdcvInvocation(settings);
  const cacheKey = JSON.stringify(invocation);
  if (dictionaryCache && dictionaryCache.key === cacheKey && Date.now() - dictionaryCache.at < 60_000) {
    return dictionaryCache.items;
  }
  const result = await execFileAsync(invocation.command, [...invocation.baseArgs, "-l"], {
    encoding: "utf8",
    timeout: 8000,
    maxBuffer: 2 * 1024 * 1024,
  });
  const items: DictionaryInfo[] = [];
  const seen = new Set<string>();
  for (const rawLine of result.stdout.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || /^Dictionary['’]s name/i.test(line)) continue;
    const match = line.match(/^(.*?)\s+(\d+)$/);
    if (!match) continue;
    const name = match[1]!.trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    items.push({ name, words: Number(match[2]) });
  }
  dictionaryCache = { key: cacheKey, at: Date.now(), items };
  return items;
}

async function lookupWord(
  rawWord: unknown,
  rawDictionary: unknown,
  settings: ServiceOptions,
): Promise<LookupResult> {
  const word = normalizeSelection(rawWord);
  if (!word) return { ok: false, reason: "bad-request", message: "Word cannot be empty." };
  const dictionary = typeof rawDictionary === "string" ? rawDictionary.trim().slice(0, 256) : "";
  const invocation = sdcvInvocation(settings);

  try {
    const args = [
      ...invocation.baseArgs,
      ...(dictionary ? ["-u", dictionary] : []),
      "-j",
      "-n",
      "-0",
      "-1",
      "--",
      word,
    ];
    const result = await execFileAsync(invocation.command, args, {
      encoding: "utf8",
      timeout: 8000,
      maxBuffer: 2 * 1024 * 1024,
    });
    const entry = readDictionaryEntry(result.stdout);
    if (!entry) return { ok: true, word, found: false, reason: "not-found" };
    return {
      ok: true,
      word,
      found: true,
      dictionary: entry.dictionary,
      definition: entry.definition,
      senses: splitSenses(entry.definition),
    };
  } catch (error) {
    const err = error as { code?: number | string; killed?: boolean; message?: string };
    if (err?.code === "ENOENT") {
      return { ok: true, word, found: false, reason: "sdcv-missing" };
    }
    if (err?.code === 2 || err?.code === "2") {
      return { ok: true, word, found: false, reason: "not-found" };
    }
    return {
      ok: true,
      word,
      found: false,
      reason: "lookup-failed",
      message: err?.killed ? "sdcv timed out." : err?.message || "sdcv could not be started.",
    };
  }
}

const port = Number(process.env.OPENCHAMBER_SERVICE_PORT);
const token = process.env.OPENCHAMBER_SERVICE_TOKEN ?? "";
if (!port || !token) {
  console.error("OPENCHAMBER_SERVICE_PORT and OPENCHAMBER_SERVICE_TOKEN are required");
  process.exit(1);
}

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

const server = http.createServer((req, res) => {
  if (req.headers.authorization !== `Bearer ${token}`) {
    sendJson(res, 401, { ok: false, error: "unauthorized" });
    return;
  }

  const url = new URL(req.url ?? "/", "http://127.0.0.1");

  if (req.method === "GET" && url.pathname === "/health") {
    sendJson(res, 200, { ok: true, service: "openchamber-dictionary" });
    return;
  }

  if (req.method === "GET" && url.pathname === "/dictionaries") {
    void listDictionaries(optionsFromQuery(url))
      .then(
        (dictionaries) => sendJson(res, 200, { ok: true, dictionaries }),
        (error: unknown) => {
          const err = error as { code?: string; message?: string };
          sendJson(res, 200, {
            ok: true,
            dictionaries: [],
            reason: err?.code === "ENOENT" ? "sdcv-missing" : "lookup-failed",
            message: err?.message,
          });
        },
      );
    return;
  }

  if (req.method === "GET" && url.pathname === "/lookup") {
    void lookupWord(
      url.searchParams.get("word"),
      url.searchParams.get("dict"),
      optionsFromQuery(url),
    ).then((result) => {
      const status = result.ok ? 200 : 400;
      sendJson(res, status, result);
    });
    return;
  }

  sendJson(res, 404, { ok: false, error: "not-found" });
});

server.listen(port, "127.0.0.1");
