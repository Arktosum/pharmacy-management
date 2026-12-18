import {
  Disease,
  Kingdom,
  KnowledgeSource,
  Medicine,
  PendingFilterImport,
  VisitPrescription,
  VisitSymptomRef,
} from "../types";

export function getLocalDateISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatDisplayDate(isoDate: string): string {
  if (!isoDate) return "";
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function normalizeSymptomName(name?: string): string {
  return (name || "").trim().toLowerCase();
}

/**
 * Resolves a stored VisitSymptomRef against the currently selected knowledge base's diseases.
 * Prefers exact ID match when from the same source, falling back to case-insensitive name match.
 */
export function resolveSymptomInDatabase(
  symptom: VisitSymptomRef,
  diseases: Disease[],
  activeSource: KnowledgeSource
): Disease | null {
  if (symptom.source === activeSource && symptom.id) {
    const byId = diseases.find((d) => d.id === symptom.id);
    if (byId) return byId;
  }
  const targetName = normalizeSymptomName(symptom.name);
  return (
    diseases.find((d) => normalizeSymptomName(d.name) === targetName) ?? null
  );
}

/**
 * Resolves the Kingdom of a VisitPrescription by checking the source database first
 * (by ID or name), then falling back to the other knowledge base by name.
 */
export function resolvePrescriptionKingdom(
  rx: VisitPrescription,
  mapperMeds: Medicine[] = [],
  tipsMeds: Medicine[] = []
): string | undefined {
  if (!rx?.medicineName) return undefined;
  const targetName = normalizeSymptomName(rx.medicineName);
  const primaryList = rx.source === "tips" ? tipsMeds : mapperMeds;
  const secondaryList = rx.source === "tips" ? mapperMeds : tipsMeds;

  if (rx.medicineId) {
    const byId = primaryList.find((m) => m.id === rx.medicineId);
    if (byId?.kingdom) return byId.kingdom;
  }

  const byPrimaryName = primaryList.find(
    (m) => normalizeSymptomName(m.name) === targetName
  );
  if (byPrimaryName?.kingdom) return byPrimaryName.kingdom;

  const bySecondaryName = secondaryList.find(
    (m) => normalizeSymptomName(m.name) === targetName
  );
  return bySecondaryName?.kingdom;
}

/** Reads the persisted Remedy Filter state from localStorage for a given knowledge source. */
export function readSavedRemedyFilter(
  source: KnowledgeSource
): PendingFilterImport | null {
  const storageKey =
    source === "tips" ? "tips_remedy_filter" : "mapper_remedy_filter";
  try {
    const rawDiseases = localStorage.getItem(`${storageKey}_diseases`);
    if (!rawDiseases) return null;
    const parsedDiseases = JSON.parse(rawDiseases) as Disease[];
    if (!Array.isArray(parsedDiseases) || parsedDiseases.length === 0) {
      return null;
    }

    const symptoms: VisitSymptomRef[] = parsedDiseases.map((d) => ({
      id: d.id,
      name: d.name,
      source,
    }));

    let entryIds = new Set<string>();
    const rawEntry = localStorage.getItem(`${storageKey}_entry_ids`);
    if (rawEntry) {
      const parsedEntry = JSON.parse(rawEntry);
      if (Array.isArray(parsedEntry)) entryIds = new Set(parsedEntry);
    }

    const entrySymptomNames = parsedDiseases
      .filter((d) => entryIds.has(d.id))
      .map((d) => normalizeSymptomName(d.name));

    const savedMode = localStorage.getItem(`${storageKey}_mode`);
    const filterMode: "and" | "or" | "entry" =
      savedMode === "or" || savedMode === "entry" ? savedMode : "and";

    const savedKingdom = localStorage.getItem(`${storageKey}_kingdom`);
    const selectedKingdom: "all" | Kingdom =
      savedKingdom === "Plant" ||
      savedKingdom === "Mineral" ||
      savedKingdom === "Animal"
        ? savedKingdom
        : "all";

    return {
      symptoms,
      entrySymptomNames,
      filterMode,
      selectedKingdom,
      source,
    };
  } catch {
    return null;
  }
}

/** Merges incoming symptoms into an existing list without duplicating normalized names. */
export function mergeVisitSymptoms(
  existing: VisitSymptomRef[],
  incoming: VisitSymptomRef[]
): VisitSymptomRef[] {
  const seen = new Set(existing.map((s) => normalizeSymptomName(s.name)));
  const merged = [...existing];
  for (const sym of incoming) {
    const key = normalizeSymptomName(sym.name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    merged.push(sym);
  }
  return merged;
}
