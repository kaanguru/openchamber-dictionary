import { connectHost, HostRequestError, type GuestItem } from "@openchamber/sdk";
import { applyHostReady } from "@openchamber/sdk/ui";

type Language = "en" | "tr";
type LanguagePreference = "auto" | Language;

type Preferences = {
  language: LanguagePreference;
  dictionaryDir: string;
  sdcvPath: string;
};

const DEFAULT_PREFERENCES: Preferences = {
  language: "auto",
  dictionaryDir: "",
  sdcvPath: "",
};

const STRINGS: Record<Language, Record<string, string>> = {
  en: {
    appTitle: "Dictionary",
    close: "Close",
    placeholder: "Type a word to look up…",
    wordLabel: "Word to look up",
    search: "Search",
    language: "Language / dictionary",
    allDictionaries: "All dictionaries",
    allDictionariesCount: "All dictionaries ({count})",
    hint: "Right-click selected text → Dictionary",
    escClose: "Press Esc to close",
    copy: "Copy",
    copied: "Copied",
    copyFailed: "Copy failed",
    loading: "Looking up…",
    idle: "Select text in a message and choose Dictionary, or type a word above.",
    emptyQuery: "Type a word or select text to look up.",
    notFound: "Not found in the dictionary.",
    sdcvMissing: "sdcv was not found. Install sdcv and add StarDict dictionary files.",
    sdcvHint: "Open Settings in the panel header to set a custom sdcv command or dictionary folder.",
    invalidResponse: "The dictionary service returned an invalid response (HTTP {status}).",
    lookupFailed: "Dictionary lookup failed.",
    serviceUnreachable: "Could not reach the local dictionary service.\n{reason}",
    settings: "Settings",
    back: "Back",
    settingsTitle: "Dictionary settings",
    interfaceLanguage: "Interface language",
    languageAuto: "Auto (follow OpenChamber)",
    languageEnglish: "English",
    languageTurkish: "Türkçe",
    dictionaryDirLabel: "Additional StarDict directory",
    dictionaryDirPlaceholder: "Example: ~/.local/share/stardict/dic",
    dictionaryDirHelp:
      "Optional. Searched in addition to sdcv's default directories. ~ is expanded.",
    sdcvPathLabel: "sdcv command",
    sdcvPathPlaceholder: "sdcv",
    sdcvPathHelp: "Command or full path to sdcv. Leave empty to use sdcv from PATH.",
    save: "Save",
    saved: "Settings saved.",
    saveFailed: "Could not save settings.",
    dictCount: "{count} dictionary loaded.",
    dictCountPlural: "{count} dictionaries loaded.",
    sdcvMissingSettings: "sdcv was not found with these settings.",
    setupNote: "Requires sdcv and StarDict dictionary files (.ifo, .idx, .dict).",
  },
  tr: {
    appTitle: "Sözlük",
    close: "Kapat",
    placeholder: "Aramak için kelime yaz…",
    wordLabel: "Aranacak kelime",
    search: "Ara",
    language: "Dil / sözlük",
    allDictionaries: "Tüm sözlükler",
    allDictionariesCount: "Tüm sözlükler ({count})",
    hint: "Seçili metin üzerinden sağ tık → Sözlük",
    escClose: "Esc ile kapat",
    copy: "Kopyala",
    copied: "Kopyalandı",
    copyFailed: "Kopyalanamadı",
    loading: "Aranıyor…",
    idle: "Bir mesajda metin seçip Sözlük'ü seç veya yukarıya kelime yaz.",
    emptyQuery: "Aramak için bir kelime yaz veya metin seç.",
    notFound: "Sözlükte bulunamadı.",
    sdcvMissing: "sdcv bulunamadı. sdcv kur ve StarDict sözlük dosyalarını ekle.",
    sdcvHint: "Panel başlığındaki Ayarlar'dan komut veya sözlük klasörünü değiştirebilirsin.",
    invalidResponse: "Sözlük servisi geçersiz yanıt verdi (HTTP {status}).",
    lookupFailed: "Sözlük araması başarısız oldu.",
    serviceUnreachable: "Yerel sözlük servisine ulaşılamadı.\n{reason}",
    settings: "Ayarlar",
    back: "Geri",
    settingsTitle: "Sözlük ayarları",
    interfaceLanguage: "Arayüz dili",
    languageAuto: "Otomatik (OpenChamber dili)",
    languageEnglish: "English",
    languageTurkish: "Türkçe",
    dictionaryDirLabel: "Ek StarDict klasörü",
    dictionaryDirPlaceholder: "Örnek: ~/.local/share/stardict/dic",
    dictionaryDirHelp:
      "İsteğe bağlı. sdcv'nin varsayılan klasörlerine ek olarak taranır. ~ genişletilir.",
    sdcvPathLabel: "sdcv komutu",
    sdcvPathPlaceholder: "sdcv",
    sdcvPathHelp: "sdcv komutu veya tam yolu. PATH'teki sdcv için boş bırak.",
    save: "Kaydet",
    saved: "Ayarlar kaydedildi.",
    saveFailed: "Ayarlar kaydedilemedi.",
    dictCount: "{count} sözlük yüklendi.",
    dictCountPlural: "{count} sözlük yüklendi.",
    sdcvMissingSettings: "Bu ayarlarla sdcv bulunamadı.",
    setupNote: "sdcv ve StarDict sözlük dosyaları (.ifo, .idx, .dict) gerekir.",
  },
};

type LookupResponse = {
  ok?: boolean;
  word?: string;
  found?: boolean;
  dictionary?: string;
  definition?: string;
  senses?: string[];
  reason?: "not-found" | "sdcv-missing" | "lookup-failed" | "bad-request";
  message?: string;
};

type DictionaryInfo = { name: string; words: number };

type DictionaryListResponse = {
  ok?: boolean;
  dictionaries?: DictionaryInfo[];
  reason?: "sdcv-missing" | "lookup-failed";
  message?: string;
};

type ResultState =
  | { kind: "idle" }
  | { kind: "loading"; word: string }
  | { kind: "message"; word: string; message: string; tone?: "error" | "warning" }
  | { kind: "sdcv-missing"; word: string }
  | { kind: "result"; word: string; dictionary: string; senses: string[] };

type IconName = "settings" | "back" | "close";
const ICON_PATHS: Record<IconName, string[]> = {
  settings: [
    "M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2Z",
    "M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  ],
  back: ["m15 18-6-6 6-6"],
  close: ["M18 6 6 18", "m6 6 12 12"],
};

function createIcon(name: IconName): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("dict-icon");
  for (const d of ICON_PATHS[name]) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    svg.append(path);
  }
  return svg;
}

function renderIconButton(button: HTMLButtonElement, icon: IconName, label: string): void {
  button.replaceChildren(createIcon(icon));
  button.setAttribute("aria-label", label);
  button.title = label;
}

const host = connectHost();
const root = document.querySelector<HTMLDivElement>("#root");
if (!root) throw new Error("Missing #root");

const app = document.createElement("main");
app.className = "dict-app";

const header = document.createElement("header");
header.className = "dict-header";
const kicker = document.createElement("span");
kicker.className = "dict-kicker";
const headerActions = document.createElement("div");
headerActions.className = "dict-header-actions";
const settingsToggle = document.createElement("button");
settingsToggle.type = "button";
settingsToggle.className = "dict-icon-button";
const closeButton = document.createElement("button");
closeButton.type = "button";
closeButton.className = "dict-icon-button";
closeButton.hidden = true;
closeButton.addEventListener("click", () => void host.close());
headerActions.append(settingsToggle, closeButton);
header.append(kicker, headerActions);
app.append(header);

const lookupView = document.createElement("div");
lookupView.className = "dict-view";

const search = document.createElement("form");
search.className = "dict-search";
const input = document.createElement("input");
input.className = "dict-input";
input.type = "text";
input.autocomplete = "off";
input.spellcheck = false;
input.maxLength = 200;
const searchButton = document.createElement("button");
searchButton.type = "submit";
searchButton.className = "dict-button primary";
search.append(input, searchButton);
lookupView.append(search);

const languageRow = document.createElement("div");
languageRow.className = "dict-language";
const languageLabel = document.createElement("label");
languageLabel.className = "dict-language-label";
languageLabel.htmlFor = "dict-language-select";
const dictSelect = document.createElement("select");
dictSelect.id = "dict-language-select";
dictSelect.className = "dict-select";
languageRow.append(languageLabel, dictSelect);
lookupView.append(languageRow);

const result = document.createElement("section");
result.className = "dict-result";
result.setAttribute("aria-live", "polite");
lookupView.append(result);

const footer = document.createElement("footer");
footer.className = "dict-footer";
const hint = document.createElement("span");
hint.className = "dict-hint";
const copyButton = document.createElement("button");
copyButton.type = "button";
copyButton.className = "dict-button ghost";
copyButton.hidden = true;
footer.append(hint, copyButton);
lookupView.append(footer);
app.append(lookupView);

const settingsView = document.createElement("section");
settingsView.className = "dict-settings";
settingsView.hidden = true;
const settingsForm = document.createElement("form");
settingsForm.className = "dict-settings-form";

const settingsTitle = document.createElement("h2");
settingsTitle.className = "dict-settings-title";

function createField(labelText: string, control: HTMLElement, helpText?: string) {
  const wrapper = document.createElement("div");
  wrapper.className = "dict-field";
  const label = document.createElement("label");
  label.className = "dict-field-label";
  label.textContent = labelText;
  label.htmlFor = control.id;
  wrapper.append(label, control);
  const help = document.createElement("p");
  help.className = "dict-field-help";
  if (helpText) help.textContent = helpText;
  wrapper.append(help);
  return { wrapper, label, help };
}

const interfaceLanguageSelect = document.createElement("select");
interfaceLanguageSelect.id = "dict-pref-language";
interfaceLanguageSelect.className = "dict-input";
const optAuto = document.createElement("option");
optAuto.value = "auto";
const optEn = document.createElement("option");
optEn.value = "en";
const optTr = document.createElement("option");
optTr.value = "tr";
interfaceLanguageSelect.append(optAuto, optEn, optTr);
const interfaceLanguageField = createField("", interfaceLanguageSelect);

const dictionaryDirInput = document.createElement("input");
dictionaryDirInput.id = "dict-pref-dir";
dictionaryDirInput.className = "dict-input";
dictionaryDirInput.type = "text";
dictionaryDirInput.autocomplete = "off";
dictionaryDirInput.spellcheck = false;
dictionaryDirInput.maxLength = 2000;
const dictionaryDirField = createField("", dictionaryDirInput);

const sdcvPathInput = document.createElement("input");
sdcvPathInput.id = "dict-pref-sdcv";
sdcvPathInput.className = "dict-input";
sdcvPathInput.type = "text";
sdcvPathInput.autocomplete = "off";
sdcvPathInput.spellcheck = false;
sdcvPathInput.maxLength = 2000;
const sdcvPathField = createField("", sdcvPathInput);

const setupNote = document.createElement("p");
setupNote.className = "dict-field-help";

const settingsActions = document.createElement("div");
settingsActions.className = "dict-settings-actions";
const saveButton = document.createElement("button");
saveButton.type = "submit";
saveButton.className = "dict-button primary";
const settingsStatus = document.createElement("span");
settingsStatus.className = "dict-save-status";
settingsStatus.setAttribute("aria-live", "polite");
settingsActions.append(saveButton, settingsStatus);

settingsForm.append(
  settingsTitle,
  interfaceLanguageField.wrapper,
  dictionaryDirField.wrapper,
  sdcvPathField.wrapper,
  setupNote,
  settingsActions,
);
settingsView.append(settingsForm);
app.append(settingsView);

root.append(app);

let surface: string = "panel";
let hostLocale = "en";
let language: Language = "en";
let showingSettings = false;

let requestSequence = 0;
let lastAutoWord = "";
let lastItemKey = "";
let copyTimer: number | undefined;
let copyLabel: "copy" | "copied" | "copyFailed" = "copy";
let settingsStatusTimer: number | undefined;

let preferences: Preferences = { ...DEFAULT_PREFERENCES };
let storageOptions: { scope: "device" } | undefined;
let selectedDictionary = "";
let dictionaries: DictionaryInfo[] = [];
let dictionariesLoaded = false;
let dictionariesRequested = false;
let dictionariesOutcome: "ok" | "sdcv-missing" | "lookup-failed" | "unreachable" = "unreachable";
let initialized = false;
let initPromise: Promise<void> | undefined;
let resultState: ResultState = { kind: "idle" };

function t(key: string, vars: Record<string, string> = {}): string {
  const template = STRINGS[language][key] ?? STRINGS.en[key] ?? key;
  return template.replace(/\{(\w+)\}/g, (_match, name: string) => vars[name] ?? `{${name}}`);
}

function resolveLanguage(): Language {
  if (preferences.language === "tr" || preferences.language === "en") return preferences.language;
  return (hostLocale || "en").toLowerCase().startsWith("tr") ? "tr" : "en";
}

function localeTag(): string {
  return language === "tr" ? "tr-TR" : "en-US";
}

function normalizeSelection(value: string): string {
  return value
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[.,;:!?…"'“”‘’()[\]{}]+|[.,;:!?…"'“”‘’()[\]{}]+$/g, "")
    .trim()
    .slice(0, 100);
}

function serviceConfigQuery(): Record<string, string> {
  const query: Record<string, string> = {};
  const dir = preferences.dictionaryDir.trim();
  const sdcv = preferences.sdcvPath.trim();
  if (dir) query.dir = dir;
  if (sdcv) query.sdcv = sdcv;
  return query;
}

function updateKicker(): void {
  if (showingSettings) {
    kicker.textContent = t("settingsTitle");
    return;
  }
  if (selectedDictionary) {
    kicker.textContent = selectedDictionary;
  } else if (dictionaries.length === 1) {
    kicker.textContent = dictionaries[0]!.name;
  } else if (dictionaries.length > 1) {
    kicker.textContent = t("allDictionariesCount", { count: String(dictionaries.length) });
  } else {
    kicker.textContent = t("appTitle");
  }
}

function renderDictionaryOptions(): void {
  dictSelect.replaceChildren();
  const allOption = document.createElement("option");
  allOption.value = "";
  allOption.textContent = t("allDictionaries");
  dictSelect.append(allOption);
  for (const item of dictionaries) {
    const option = document.createElement("option");
    option.value = item.name;
    option.textContent = `${item.name} (${item.words.toLocaleString(localeTag())})`;
    dictSelect.append(option);
  }
  if (dictionariesLoaded && selectedDictionary && !dictionaries.some((item) => item.name === selectedDictionary)) {
    selectedDictionary = "";
  }
  dictSelect.value = selectedDictionary;
  updateKicker();
}

function renderResult(): void {
  result.replaceChildren();
  const state = resultState;

  if (state.kind === "idle") {
    const message = document.createElement("p");
    message.className = "dict-message";
    message.textContent = t("idle");
    result.append(message);
    copyButton.hidden = true;
    return;
  }

  if (state.kind === "loading") {
    const title = document.createElement("h1");
    title.className = "dict-word";
    title.textContent = state.word;
    const spinner = document.createElement("div");
    spinner.className = "dict-spinner";
    spinner.textContent = t("loading");
    result.append(title, spinner);
    copyButton.hidden = true;
    return;
  }

  if (state.kind === "sdcv-missing") {
    if (state.word) {
      const title = document.createElement("h1");
      title.className = "dict-word";
      title.textContent = state.word;
      result.append(title);
    }
    const banner = document.createElement("div");
    banner.className = "dict-banner warning";
    const first = document.createElement("div");
    first.textContent = t("sdcvMissing");
    const second = document.createElement("div");
    second.textContent = t("sdcvHint");
    banner.append(first, second);
    result.append(banner);
    copyButton.hidden = true;
    return;
  }

  if (state.kind === "message") {
    if (state.word) {
      const title = document.createElement("h1");
      title.className = "dict-word";
      title.textContent = state.word;
      result.append(title);
    }
    if (state.tone) {
      const banner = document.createElement("div");
      banner.className = `dict-banner ${state.tone}`;
      banner.textContent = state.message;
      result.append(banner);
    } else {
      const message = document.createElement("p");
      message.className = "dict-message";
      message.textContent = state.message;
      result.append(message);
    }
    copyButton.hidden = true;
    return;
  }

  const title = document.createElement("h1");
  title.className = "dict-word";
  title.textContent = state.word;
  result.append(title);

  if (state.dictionary) {
    const source = document.createElement("p");
    source.className = "dict-source";
    source.textContent = state.dictionary;
    result.append(source);
  }

  const list = document.createElement("ul");
  list.className = "dict-senses";
  for (const sense of state.senses) {
    const item = document.createElement("li");
    item.textContent = sense;
    list.append(item);
  }
  result.append(list);
  copyButton.hidden = false;
  copyButton.textContent = t(copyLabel);
}

function refreshUi(): void {
  renderIconButton(
    settingsToggle,
    showingSettings ? "back" : "settings",
    showingSettings ? t("back") : t("settings"),
  );
  renderIconButton(closeButton, "close", t("close"));
  input.placeholder = t("placeholder");
  input.setAttribute("aria-label", t("wordLabel"));
  searchButton.textContent = t("search");
  languageLabel.textContent = t("language");
  hint.textContent = surface === "dialog" ? t("escClose") : t("hint");

  settingsTitle.textContent = t("settingsTitle");
  interfaceLanguageField.label.textContent = t("interfaceLanguage");
  optAuto.textContent = t("languageAuto");
  optEn.textContent = t("languageEnglish");
  optTr.textContent = t("languageTurkish");
  dictionaryDirField.label.textContent = t("dictionaryDirLabel");
  dictionaryDirInput.placeholder = t("dictionaryDirPlaceholder");
  dictionaryDirField.help.textContent = t("dictionaryDirHelp");
  sdcvPathField.label.textContent = t("sdcvPathLabel");
  sdcvPathInput.placeholder = t("sdcvPathPlaceholder");
  sdcvPathField.help.textContent = t("sdcvPathHelp");
  setupNote.textContent = t("setupNote");
  saveButton.textContent = t("save");

  renderDictionaryOptions();
  renderResult();
}

function populateSettingsForm(): void {
  interfaceLanguageSelect.value = preferences.language;
  dictionaryDirInput.value = preferences.dictionaryDir;
  sdcvPathInput.value = preferences.sdcvPath;
}

function setView(openSettings: boolean): void {
  showingSettings = openSettings;
  lookupView.hidden = showingSettings;
  settingsView.hidden = !showingSettings;
  settingsStatus.textContent = "";
  refreshUi();
  if (!showingSettings && !input.value.trim() && surface === "dialog") {
    input.focus();
  }
}

function populateDictionaries(items: DictionaryInfo[]): void {
  dictionaries = items;
  dictionariesLoaded = true;
  renderDictionaryOptions();
}

function renderLookup(data: LookupResponse, fallbackWord: string): void {
  const word = data.word || fallbackWord;
  if (data.reason === "sdcv-missing") {
    resultState = { kind: "sdcv-missing", word };
    renderResult();
    return;
  }
  if (data.reason === "lookup-failed") {
    resultState = {
      kind: "message",
      word,
      message: data.message ? `${t("lookupFailed")} ${data.message}` : t("lookupFailed"),
      tone: "error",
    };
    renderResult();
    return;
  }
  if (data.reason === "not-found" || !data.found || !data.senses?.length) {
    resultState = { kind: "message", word, message: t("notFound") };
    renderResult();
    return;
  }
  resultState = {
    kind: "result",
    word,
    dictionary: data.dictionary ?? "",
    senses: data.senses,
  };
  copyLabel = "copy";
  renderResult();
}

async function lookup(rawText: string, options: { force?: boolean } = {}): Promise<void> {
  const word = normalizeSelection(rawText);
  if (!word) {
    resultState = { kind: "message", word: "", message: t("emptyQuery"), tone: "warning" };
    renderResult();
    return;
  }

  if (!options.force && word === lastAutoWord) return;
  lastAutoWord = word;

  const current = ++requestSequence;
  resultState = { kind: "loading", word };
  renderResult();
  try {
    const response = await host.serviceRequest({
      method: "GET",
      path: "/lookup",
      query: {
        word,
        ...(selectedDictionary ? { dict: selectedDictionary } : {}),
        ...serviceConfigQuery(),
      },
    });
    if (current !== requestSequence) return;

    let data: LookupResponse;
    try {
      data = JSON.parse(response.body) as LookupResponse;
    } catch {
      resultState = {
        kind: "message",
        word,
        message: t("invalidResponse", { status: String(response.status) }),
        tone: "error",
      };
      renderResult();
      return;
    }

    if (response.status >= 400 || data.ok === false) {
      resultState = {
        kind: "message",
        word,
        message: t("lookupFailed"),
        tone: "error",
      };
      renderResult();
      return;
    }
    renderLookup(data, word);
  } catch (error) {
    if (current !== requestSequence) return;
    const reason =
      error instanceof HostRequestError
        ? `${error.code}: ${error.message}`
        : error instanceof Error
          ? error.message
          : String(error);
    resultState = {
      kind: "message",
      word,
      message: t("serviceUnreachable", { reason }),
      tone: "error",
    };
    renderResult();
  }
}

async function loadPreferences(): Promise<void> {
  try {
    const stored = await host.storage.get("preferences", storageOptions);
    if (stored && typeof stored === "object" && !Array.isArray(stored)) {
      const record = stored as Record<string, unknown>;
      preferences = {
        language:
          record.language === "tr" || record.language === "en" || record.language === "auto"
            ? record.language
            : "auto",
        dictionaryDir: typeof record.dictionaryDir === "string" ? record.dictionaryDir : "",
        sdcvPath: typeof record.sdcvPath === "string" ? record.sdcvPath : "",
      };
    }
  } catch {
    // Use defaults when storage is unavailable.
  }
  language = resolveLanguage();
  populateSettingsForm();
}

async function loadStoredDictionary(): Promise<void> {
  try {
    const stored = await host.storage.get("selected-dictionary", storageOptions);
    if (typeof stored === "string" && stored) {
      selectedDictionary = stored;
      renderDictionaryOptions();
    }
  } catch {
    // Storage is optional; continue with all dictionaries.
  }
}

async function loadDictionaries(): Promise<void> {
  if (dictionariesRequested) return;
  dictionariesRequested = true;
  try {
    const response = await host.serviceRequest({
      method: "GET",
      path: "/dictionaries",
      query: serviceConfigQuery(),
    });
    let data: DictionaryListResponse;
    try {
      data = JSON.parse(response.body) as DictionaryListResponse;
    } catch {
      dictionariesOutcome = "lookup-failed";
      return;
    }
    if (response.status >= 400 || data.ok === false) {
      dictionariesOutcome = "lookup-failed";
      return;
    }
    if (Array.isArray(data.dictionaries)) populateDictionaries(data.dictionaries);
    if (data.reason === "sdcv-missing") {
      dictionariesOutcome = "sdcv-missing";
      if (resultState.kind === "idle") {
        resultState = { kind: "sdcv-missing", word: "" };
        renderResult();
      }
    } else if (data.reason === "lookup-failed") {
      dictionariesOutcome = "lookup-failed";
    } else {
      dictionariesOutcome = "ok";
    }
  } catch {
    dictionariesOutcome = "unreachable";
  }
}

async function reloadDictionaries(): Promise<void> {
  dictionariesRequested = false;
  dictionariesLoaded = false;
  dictionaries = [];
  dictionariesOutcome = "unreachable";
  await loadDictionaries();
}

function ensureInitialized(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      await loadPreferences();
      await loadStoredDictionary();
      await loadDictionaries();
    })();
  }
  return initPromise;
}

function acceptItem(item: GuestItem | null): void {
  if (!item || item.kind !== "selection") return;
  const word = normalizeSelection(item.text);
  if (!word) return;
  const key = `${item.action}:${item.messageId}:${word}`;
  if (key === lastItemKey && input.value === word) return;
  lastItemKey = key;
  input.value = word;
  void lookup(word, { force: true });
}

search.addEventListener("submit", (event) => {
  event.preventDefault();
  setView(false);
  void ensureInitialized().then(() => lookup(input.value, { force: true }));
});

dictSelect.addEventListener("change", () => {
  selectedDictionary = dictSelect.value;
  updateKicker();
  void host.storage.set("selected-dictionary", selectedDictionary, storageOptions).catch(() => {});
  const word = normalizeSelection(input.value);
  if (word) void lookup(word, { force: true });
});

settingsToggle.addEventListener("click", () => {
  if (!showingSettings) {
    populateSettingsForm();
    setView(true);
  } else {
    setView(false);
  }
});

settingsForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const nextLanguage = interfaceLanguageSelect.value;
  preferences = {
    language: nextLanguage === "en" || nextLanguage === "tr" ? nextLanguage : "auto",
    dictionaryDir: dictionaryDirInput.value.trim(),
    sdcvPath: sdcvPathInput.value.trim(),
  };
  void (async () => {
    try {
      await host.storage.set("preferences", preferences, storageOptions);
    } catch {
      settingsStatus.textContent = t("saveFailed");
      settingsStatus.className = "dict-save-status error";
      return;
    }

    const nextResolvedLanguage = resolveLanguage();
    if (nextResolvedLanguage !== language) {
      language = nextResolvedLanguage;
      refreshUi();
    }
    await reloadDictionaries();

    if (dictionariesOutcome === "sdcv-missing") {
      settingsStatus.textContent = t("sdcvMissingSettings");
      settingsStatus.className = "dict-save-status error";
    } else {
      const count = dictionaries.length;
      const countText = t(count === 1 ? "dictCount" : "dictCountPlural", { count: String(count) });
      settingsStatus.textContent =
        dictionariesOutcome === "ok" ? `${t("saved")} ${countText}` : t("saved");
      settingsStatus.className =
        dictionariesOutcome === "ok" ? "dict-save-status success" : "dict-save-status";
    }

    if (settingsStatusTimer !== undefined) window.clearTimeout(settingsStatusTimer);
    settingsStatusTimer = window.setTimeout(() => {
      settingsStatus.textContent = "";
      settingsStatus.className = "dict-save-status";
    }, 4000);

    if (input.value.trim()) void lookup(input.value, { force: true });
  })();
});

copyButton.addEventListener("click", () => {
  if (resultState.kind !== "result") return;
  const text = resultState.senses.join("; ");
  if (!text) return;
  void host.writeClipboard(text).then(
    () => {
      copyLabel = "copied";
      copyButton.textContent = t("copied");
      if (copyTimer !== undefined) window.clearTimeout(copyTimer);
      copyTimer = window.setTimeout(() => {
        copyLabel = "copy";
        copyButton.textContent = t("copy");
      }, 1500);
    },
    () => {
      copyLabel = "copyFailed";
      copyButton.textContent = t("copyFailed");
    },
  );
});

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && surface === "dialog") {
    event.preventDefault();
    if (showingSettings) setView(false);
    else void host.close();
  }
});

host.onReady((context) => {
  applyHostReady(context, document.documentElement);
  surface = context.surface;
  hostLocale = context.locale || hostLocale;
  if (context.features?.deviceStorage) storageOptions = { scope: "device" };
  closeButton.hidden = surface !== "dialog";
  refreshUi();
  if (!initialized) {
    initialized = true;
    void ensureInitialized().then(() => acceptItem(context.item));
  } else {
    void ensureInitialized().then(() => acceptItem(context.item));
  }
  if (!context.item && surface === "dialog" && document.activeElement !== input) {
    input.focus();
  }
});

const maybeOnLocale = host as unknown as {
  onLocale?: (listener: (locale: string) => void) => () => void;
};
maybeOnLocale.onLocale?.((locale) => {
  hostLocale = locale;
  const nextLanguage = resolveLanguage();
  if (nextLanguage !== language) {
    language = nextLanguage;
    refreshUi();
  }
});

host.onItem((item) => {
  void ensureInitialized().then(() => acceptItem(item));
});

window.addEventListener("pagehide", () => {
  host.dispose();
});
