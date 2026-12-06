// SearchLinker.tsx
import { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import {
  Pill,
  Stethoscope,
  ArrowRight,
  ChevronRight,
  Maximize2,
  Minimize2,
  Search as SearchIcon,
  X,
  Check,
  SlidersHorizontal,
} from "lucide-react";
import Card from "./Card";
import GraphInspectorDrawer, { InspectedNode } from "./GraphInspectorDrawer";
import { matchesSearch, getSearchMatcher } from "../Utils";
import {
  useGetMedicinesQuery,
  useGetDiseasesQuery,
  useGetLinksQuery,
  useUpdateMedicineMutation,
  useUpdateDiseaseMutation,
  useUnlinkMutation,
  useDeleteMedicineMutation,
  useDeleteDiseaseMutation,
} from "../../api/tipsApi";
import { Disease, Medicine } from "../../types";

interface SearchLinkerProps {
  initialSelection?: { type: "medicine" | "disease"; id: string; key?: number } | null;
  storageKey?: string;
}

export default function SearchLinker({
  initialSelection,
  storageKey = "tips_search",
}: SearchLinkerProps = {}): JSX.Element {
  const [type, setType] = useState<"medicine" | "disease">(() => {
    if (initialSelection?.type) return initialSelection.type;
    try {
      const saved = localStorage.getItem(`${storageKey}_type`);
      if (saved === "medicine" || saved === "disease") return saved;
    } catch {}
    return "disease";
  });
  const [query, setQuery] = useState(() => {
    try {
      return localStorage.getItem(`${storageKey}_query`) || "";
    } catch {
      return "";
    }
  });
  const [debouncedQ, setDebouncedQ] = useState(() => {
    try {
      return localStorage.getItem(`${storageKey}_query`) || "";
    } catch {
      return "";
    }
  });
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    if (initialSelection?.id) return initialSelection.id;
    try {
      return localStorage.getItem(`${storageKey}_selectedId`);
    } catch {
      return null;
    }
  });
  const [editingName, setEditingName] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);

  // 1st Hop, 2nd Hop & 3rd Hop selection states in the chain
  const [firstHopSelectedId, setFirstHopSelectedId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(`${storageKey}_firstHop`);
    } catch {
      return null;
    }
  });
  const [secondHopSelectedId, setSecondHopSelectedId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(`${storageKey}_secondHop`);
    } catch {
      return null;
    }
  });
  const [thirdHopSelectedId, setThirdHopSelectedId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(`${storageKey}_thirdHop`);
    } catch {
      return null;
    }
  });

  // Floating window state for enlarged column flow view
  const [expandedColumn, setExpandedColumn] = useState<number | null>(null);
  const [modalSearch, setModalSearch] = useState<string>("");
  const [modalLimit, setModalLimit] = useState<number>(300);
  const [itemsPerColumn, setItemsPerColumn] = useState<number>(8);

  // Sync state to localStorage so selections survive tab switches & reloads
  useEffect(() => {
    if (!storageKey) return;
    try {
      localStorage.setItem(`${storageKey}_type`, type);
      if (selectedId) localStorage.setItem(`${storageKey}_selectedId`, selectedId);
      else localStorage.removeItem(`${storageKey}_selectedId`);

      if (firstHopSelectedId) localStorage.setItem(`${storageKey}_firstHop`, firstHopSelectedId);
      else localStorage.removeItem(`${storageKey}_firstHop`);

      if (secondHopSelectedId) localStorage.setItem(`${storageKey}_secondHop`, secondHopSelectedId);
      else localStorage.removeItem(`${storageKey}_secondHop`);

      if (thirdHopSelectedId) localStorage.setItem(`${storageKey}_thirdHop`, thirdHopSelectedId);
      else localStorage.removeItem(`${storageKey}_thirdHop`);

      localStorage.setItem(`${storageKey}_query`, query);
    } catch {}
  }, [storageKey, type, selectedId, firstHopSelectedId, secondHopSelectedId, thirdHopSelectedId, query]);

  // Dedicated Entity Inspector Drawer state (opens for ANY cell)
  const [inspectedNode, setInspectedNode] = useState<InspectedNode | null>(null);
  const [inspectorHistory, setInspectorHistory] = useState<InspectedNode[]>([]);

  const handleOpenInspector = (node: InspectedNode, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setInspectedNode(node);
    setInspectorHistory([]);
  };

  const handleInspectFromDrawer = (newNode: InspectedNode) => {
    if (inspectedNode) {
      setInspectorHistory((prev) => [...prev, inspectedNode]);
    }
    setInspectedNode(newNode);
  };

  const handleBackHistory = () => {
    setInspectorHistory((prev) => {
      if (prev.length === 0) return prev;
      const next = [...prev];
      const last = next.pop()!;
      setInspectedNode(last);
      return next;
    });
  };

  const handleSetAsRootFromDrawer = (targetNode: InspectedNode) => {
    if (targetNode.type === "medicine") {
      setType("medicine");
      setSelectedId(targetNode.id);
    } else {
      setType("disease");
      setSelectedId(targetNode.id);
    }
    setInspectedNode(null);
    setExpandedColumn(null);
  };

  const openExpandedColumn = (col: number) => {
    setExpandedColumn(col);
    setModalSearch("");
    setModalLimit(300);
  };

  const handleSelectRoot = (id: string) => {
    setSelectedId(id);
    setEditing(false);
    setEditingName(null);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (inspectedNode !== null) {
          setInspectedNode(null);
        } else if (expandedColumn !== null) {
          setExpandedColumn(null);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [expandedColumn, inspectedNode]);

  useEffect(() => {
    if (initialSelection) {
      setType(initialSelection.type);
      setSelectedId(initialSelection.id);
      setEditing(false);
      setEditingName(null);
    }
  }, [initialSelection]);

  const { data: meds = [] } = useGetMedicinesQuery();
  const { data: ills = [] } = useGetDiseasesQuery();
  const { data: links = [], refetch: refetchLinks } = useGetLinksQuery();

  const [updateMed] = useUpdateMedicineMutation();
  const [updateIll] = useUpdateDiseaseMutation();
  const [unlinkM] = useUnlinkMutation();
  const [deleteMed] = useDeleteMedicineMutation();
  const [deleteIll] = useDeleteDiseaseMutation();

  // debounce query
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query]);

  // Instant client-side matches for the active query in Column 1 (Regex & Substring enabled)
  const matches = useMemo(() => {
    const list = type === "medicine" ? meds : ills;
    if (!debouncedQ) return list;
    const matcher = getSearchMatcher(debouncedQ);
    return list.filter((item) => matcher(item.name));
  }, [type, meds, ills, debouncedQ]);

  const medMap = useMemo(() => new Map(meds.map((m) => [m.id, m])), [meds]);
  const illMap = useMemo(() => new Map(ills.map((i) => [i.id, i])), [ills]);

  const DISPLAY_LIMIT = 100;
  const visibleMatches = useMemo(() => matches.slice(0, DISPLAY_LIMIT), [matches]);

  // Root entity (M1 if medicine, D1 if disease)
  const selectedItem = useMemo(() => {
    if (!selectedId) return null;
    return (type === "medicine" ? medMap.get(selectedId) : illMap.get(selectedId)) || null;
  }, [selectedId, medMap, illMap, type]);

  // Column 2 (1st Hop: D1 if medicine, M1 if disease)
  const firstHopLinks = useMemo(() => {
    if (!selectedId) return [];
    if (type === "medicine") {
      return links
        .filter((l) => l.medicineId === selectedId)
        .map((l) => illMap.get(l.diseaseId))
        .filter(Boolean) as Disease[];
    } else {
      return links
        .filter((l) => l.diseaseId === selectedId)
        .map((l) => medMap.get(l.medicineId))
        .filter(Boolean) as Medicine[];
    }
  }, [selectedId, links, medMap, illMap, type]);

  // Auto-sync firstHopSelectedId when firstHopLinks changes
  useEffect(() => {
    if (firstHopLinks.length > 0) {
      setFirstHopSelectedId((prev) => {
        if (prev && firstHopLinks.some((item) => item.id === prev)) {
          return prev;
        }
        return firstHopLinks[0].id;
      });
    } else {
      setFirstHopSelectedId(null);
    }
  }, [firstHopLinks]);

  // First hop selected item object
  const firstHopItem = useMemo(() => {
    if (!firstHopSelectedId) return null;
    return (type === "medicine" ? illMap.get(firstHopSelectedId) : medMap.get(firstHopSelectedId)) || null;
  }, [firstHopSelectedId, type, medMap, illMap]);

  // Column 3 (2nd Hop: M2 if medicine, D2 if disease)
  const secondHopLinks = useMemo(() => {
    if (!firstHopSelectedId) return [];
    if (type === "medicine") {
      // Root M1 -> D1 -> M2 (medicines linked to D1)
      return links
        .filter((l) => l.diseaseId === firstHopSelectedId)
        .map((l) => medMap.get(l.medicineId))
        .filter(Boolean) as Medicine[];
    } else {
      // Root D1 -> M1 -> D2 (diseases linked to M1)
      return links
        .filter((l) => l.medicineId === firstHopSelectedId)
        .map((l) => illMap.get(l.diseaseId))
        .filter(Boolean) as Disease[];
    }
  }, [firstHopSelectedId, links, medMap, illMap, type]);

  // Auto-sync secondHopSelectedId when secondHopLinks changes
  useEffect(() => {
    if (secondHopLinks.length > 0) {
      setSecondHopSelectedId((prev) => {
        if (prev && secondHopLinks.some((item) => item.id === prev)) {
          return prev;
        }
        return secondHopLinks[0].id;
      });
    } else {
      setSecondHopSelectedId(null);
    }
  }, [secondHopLinks]);

  // Second hop selected item object
  const secondHopItem = useMemo(() => {
    if (!secondHopSelectedId) return null;
    return (type === "medicine" ? medMap.get(secondHopSelectedId) : illMap.get(secondHopSelectedId)) || null;
  }, [secondHopSelectedId, type, medMap, illMap]);

  // Column 4 (3rd Hop: D2 if medicine, M2 if disease)
  const thirdHopLinks = useMemo(() => {
    if (!secondHopSelectedId) return [];
    if (type === "medicine") {
      // Root M1 -> D1 -> M2 -> D2 (diseases linked to M2)
      return links
        .filter((l) => l.medicineId === secondHopSelectedId)
        .map((l) => illMap.get(l.diseaseId))
        .filter(Boolean) as Disease[];
    } else {
      // Root D1 -> M1 -> D2 -> M2 (medicines linked to D2)
      return links
        .filter((l) => l.diseaseId === secondHopSelectedId)
        .map((l) => medMap.get(l.medicineId))
        .filter(Boolean) as Medicine[];
    }
  }, [secondHopSelectedId, links, medMap, illMap, type]);

  // Auto-sync thirdHopSelectedId when thirdHopLinks changes
  useEffect(() => {
    if (thirdHopLinks.length > 0) {
      setThirdHopSelectedId((prev) => {
        if (prev && thirdHopLinks.some((item) => item.id === prev)) {
          return prev;
        }
        return thirdHopLinks[0].id;
      });
    } else {
      setThirdHopSelectedId(null);
    }
  }, [thirdHopLinks]);

  // Third hop selected item object
  const thirdHopItem = useMemo(() => {
    if (!thirdHopSelectedId) return null;
    return (type === "medicine" ? illMap.get(thirdHopSelectedId) : medMap.get(thirdHopSelectedId)) || null;
  }, [thirdHopSelectedId, type, medMap, illMap]);

  // Column 5 (4th Hop / End: M3 if medicine, D3 if disease)
  const fourthHopLinks = useMemo(() => {
    if (!thirdHopSelectedId) return [];
    if (type === "medicine") {
      // Root M1 -> D1 -> M2 -> D2 -> M3 (medicines linked to D2)
      return links
        .filter((l) => l.diseaseId === thirdHopSelectedId)
        .map((l) => medMap.get(l.medicineId))
        .filter(Boolean) as Medicine[];
    } else {
      // Root D1 -> M1 -> D2 -> M2 -> D3 (diseases linked to M2)
      return links
        .filter((l) => l.medicineId === thirdHopSelectedId)
        .map((l) => illMap.get(l.diseaseId))
        .filter(Boolean) as Disease[];
    }
  }, [thirdHopSelectedId, links, medMap, illMap, type]);

  // Pre-calculated link counts for quick display on entity cards
  const linkCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const l of links) {
      counts.set(l.medicineId, (counts.get(l.medicineId) || 0) + 1);
      counts.set(l.diseaseId, (counts.get(l.diseaseId) || 0) + 1);
    }
    return counts;
  }, [links]);

  // Active expanded column modal metadata & filtered list
  const expandedColData = useMemo(() => {
    if (expandedColumn === null) return null;

    let title = "";
    let stepCode = "";
    let isMedCol = false;
    let subtitle = "";
    let rawItems: (Medicine | Disease)[] = [];
    let selectedItemId: string | null = null;
    let onSelect: ((id: string) => void) | null = null;

    if (expandedColumn === 1) {
      isMedCol = type === "medicine";
      stepCode = isMedCol ? "M1" : "D1";
      title = isMedCol ? "M1: Root Medicines" : "D1: Root Diseases";
      subtitle = `Browse & select any ${type} to explore multi-hop connections`;
      rawItems = type === "medicine" ? meds : ills;
      selectedItemId = selectedId;
      onSelect = handleSelectRoot;
    } else if (expandedColumn === 2) {
      isMedCol = type !== "medicine";
      stepCode = isMedCol ? "M1" : "D1";
      title = type === "medicine" ? "D1: Linked Diseases" : "M1: Linked Medicines";
      subtitle = selectedItem
        ? `Connections directly linked to "${selectedItem.name}"`
        : "No root item selected in Column 1";
      rawItems = firstHopLinks;
      selectedItemId = firstHopSelectedId;
      onSelect = setFirstHopSelectedId;
    } else if (expandedColumn === 3) {
      isMedCol = type === "medicine";
      stepCode = isMedCol ? "M2" : "D2";
      title = isMedCol ? "M2: Linked Medicines" : "D2: Linked Diseases";
      subtitle = firstHopItem
        ? `Connections linked to "${firstHopItem.name}"`
        : "No item selected in Column 2";
      rawItems = secondHopLinks;
      selectedItemId = secondHopSelectedId;
      onSelect = setSecondHopSelectedId;
    } else if (expandedColumn === 4) {
      isMedCol = type !== "medicine";
      stepCode = isMedCol ? "M2" : "D2";
      title = type === "medicine" ? "D2: Linked Diseases" : "M2: Linked Medicines";
      subtitle = secondHopItem
        ? `Connections linked to "${secondHopItem.name}"`
        : "No item selected in Column 3";
      rawItems = thirdHopLinks;
      selectedItemId = thirdHopSelectedId;
      onSelect = setThirdHopSelectedId;
    } else if (expandedColumn === 5) {
      isMedCol = type === "medicine";
      stepCode = isMedCol ? "M3" : "D3";
      title = isMedCol ? "M3: Linked Medicines" : "D3: Linked Diseases";
      subtitle = thirdHopItem
        ? `Terminal connections linked to "${thirdHopItem.name}"`
        : "No item selected in Column 4";
      rawItems = fourthHopLinks;
      selectedItemId = null;
      onSelect = null;
    }

    const q = modalSearch.trim();
    const filteredItems = q
      ? rawItems.filter((item) => matchesSearch(q, item.name))
      : rawItems;

    return {
      colNum: expandedColumn,
      title,
      stepCode,
      isMedCol,
      subtitle,
      rawItems,
      filteredItems,
      selectedItemId,
      onSelect,
    };
  }, [
    expandedColumn,
    modalSearch,
    type,
    meds,
    ills,
    selectedId,
    selectedItem,
    firstHopLinks,
    firstHopSelectedId,
    firstHopItem,
    secondHopLinks,
    secondHopSelectedId,
    secondHopItem,
    thirdHopLinks,
    thirdHopSelectedId,
    thirdHopItem,
    fourthHopLinks,
  ]);

  // Chunk items into vertical columns (left-to-right flow)
  const itemColumns = useMemo(() => {
    if (!expandedColData) return [];
    const list = modalSearch.trim()
      ? expandedColData.filteredItems
      : expandedColData.filteredItems.slice(0, modalLimit);

    const cols: (Medicine | Disease)[][] = [];
    for (let i = 0; i < list.length; i += itemsPerColumn) {
      cols.push(list.slice(i, i + itemsPerColumn));
    }
    return cols;
  }, [expandedColData, modalSearch, modalLimit, itemsPerColumn]);

  const startEdit = () => {
    if (!selectedItem) return;
    setEditing(true);
    setEditingName(selectedItem.name);
  };

  const saveName = async () => {
    if (!selectedItem || !editingName) return;
    const newName = editingName.trim();
    if (!newName) {
      toast.error("Name cannot be empty");
      return;
    }
    const confirmMsg = `Are you sure you want to rename ${type} "${selectedItem.name}" to "${newName}"?`;
    if (!window.confirm(confirmMsg)) return;

    try {
      if (type === "medicine") {
        await updateMed({ id: selectedItem.id, name: newName }).unwrap();
      } else {
        await updateIll({ id: selectedItem.id, name: newName }).unwrap();
      }
      toast.success("Name updated");
      setEditing(false);
      setEditingName(null);
      refetchLinks();
    } catch {
      toast.error("Update failed");
    }
  };

  const cancelEdit = () => {
    setEditing(false);
    setEditingName(null);
  };

  const handleUnlink = async (targetId: string, targetName?: string) => {
    if (!selectedId) return;
    const confirmMsg = `Are you sure you want to unlink "${selectedItem?.name}" from "${targetName || "target"}"?`;
    if (!window.confirm(confirmMsg)) return;

    const medicineId = type === "medicine" ? selectedId : targetId;
    const diseaseId = type === "disease" ? selectedId : targetId;
    try {
      await unlinkM({ medicineId, diseaseId }).unwrap();
      toast.success("Unlinked successfully");
      refetchLinks();
    } catch {
      toast.error("Unlink failed");
    }
  };

  const handleDelete = async () => {
    if (!selectedItem) return;
    const confirmMsg = `⚠️ ARE YOU SURE?\n\nDelete ${type} "${selectedItem.name}"?\nAll associated links will also be permanently deleted.`;
    if (!window.confirm(confirmMsg)) return;

    try {
      if (type === "medicine") {
        await deleteMed(selectedItem.id).unwrap();
      } else {
        await deleteIll(selectedItem.id).unwrap();
      }
      toast.success(`${type} deleted with links`);
      setSelectedId(null);
      setEditing(false);
      setEditingName(null);
      refetchLinks();
    } catch {
      toast.error("Delete failed");
    }
  };

  const isMedMode = type === "medicine";

  return (
    <div id="search-manage-section" className="scroll-mt-6 w-full min-w-0 max-w-full">
      <Card className="w-full min-w-0 max-w-full">
        {/* Header */}
        <div className="mb-4 pb-3 border-b border-slate-200">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
            <div>
              <h3 className="text-2xl font-black text-slate-900 tracking-tight">
                Search M&D
              </h3>
              <p className="text-sm text-slate-500 mt-0.5">
                {isMedMode
                  ? "Explore 5-hop chain: M1 (Root Medicine) → D1 (Diseases) → M2 (Medicines) → D2 (Diseases) → M3 (Medicines)"
                  : "Explore 5-hop chain: D1 (Root Disease) → M1 (Medicines) → D2 (Diseases) → M2 (Medicines) → D3 (Diseases)"}
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold text-slate-600 bg-slate-100 border border-slate-200">
                ⇄ Horizontal Scroll Columns
              </span>

              {selectedItem && (
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wide border shadow-xs ${
                    isMedMode
                      ? "bg-blue-50 text-blue-800 border-blue-200"
                      : "bg-emerald-50 text-emerald-800 border-emerald-200"
                  }`}
                >
                  {isMedMode ? (
                    <Pill className="w-3.5 h-3.5 text-blue-600" />
                  ) : (
                    <Stethoscope className="w-3.5 h-3.5 text-emerald-600" />
                  )}
                  <span>Mode: {type === "medicine" ? "M1 → D1 → M2 → D2 → M3" : "D1 → M1 → D2 → M2 → D3"}</span>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Visual Linked List Chain at the Top */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 mb-5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2 flex-wrap text-sm">
            <span className="text-xs uppercase font-extrabold text-slate-500 tracking-wider">
              Linked Chain:
            </span>

            {/* Node 1 (Root: M1 or D1) */}
            <div
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold border shadow-xs ${
                isMedMode
                  ? "bg-blue-600 text-white border-blue-700"
                  : "bg-emerald-600 text-white border-emerald-700"
              }`}
            >
              {isMedMode ? <Pill className="w-3.5 h-3.5" /> : <Stethoscope className="w-3.5 h-3.5" />}
              <span className="text-xs uppercase opacity-80">{isMedMode ? "M1" : "D1"}:</span>
              <span>{selectedItem ? selectedItem.name : "None"}</span>
            </div>

            <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />

            {/* Node 2 (1st Hop: D1 or M1) */}
            <div
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold border shadow-xs ${
                isMedMode
                  ? "bg-emerald-100 text-emerald-900 border-emerald-300"
                  : "bg-blue-100 text-blue-900 border-blue-300"
              }`}
            >
              {isMedMode ? (
                <Stethoscope className="w-3.5 h-3.5 text-emerald-700" />
              ) : (
                <Pill className="w-3.5 h-3.5 text-blue-700" />
              )}
              <span className="text-xs uppercase opacity-80">{isMedMode ? "D1" : "M1"}:</span>
              <span>{firstHopItem ? firstHopItem.name : "None"}</span>
            </div>

            <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />

            {/* Node 3 (2nd Hop: M2 or D2) */}
            <div
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold border shadow-xs ${
                isMedMode
                  ? "bg-blue-100 text-blue-900 border-blue-300"
                  : "bg-emerald-100 text-emerald-900 border-emerald-300"
              }`}
            >
              {isMedMode ? (
                <Pill className="w-3.5 h-3.5 text-blue-700" />
              ) : (
                <Stethoscope className="w-3.5 h-3.5 text-emerald-700" />
              )}
              <span className="text-xs uppercase opacity-80">{isMedMode ? "M2" : "D2"}:</span>
              <span>{secondHopItem ? secondHopItem.name : "None"}</span>
            </div>

            <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />

            {/* Node 4 (3rd Hop: D2 or M2) */}
            <div
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold border shadow-xs ${
                isMedMode
                  ? "bg-emerald-100 text-emerald-900 border-emerald-300"
                  : "bg-blue-100 text-blue-900 border-blue-300"
              }`}
            >
              {isMedMode ? (
                <Stethoscope className="w-3.5 h-3.5 text-emerald-700" />
              ) : (
                <Pill className="w-3.5 h-3.5 text-blue-700" />
              )}
              <span className="text-xs uppercase opacity-80">{isMedMode ? "D2" : "M2"}:</span>
              <span>{thirdHopItem ? thirdHopItem.name : "None"}</span>
            </div>

            <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />

            {/* Node 5 (4th Hop / End: M3 or D3 count) */}
            <div
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold border shadow-xs ${
                isMedMode
                  ? "bg-blue-50 text-blue-800 border-blue-200"
                  : "bg-emerald-50 text-emerald-800 border-emerald-200"
              }`}
            >
              {isMedMode ? (
                <Pill className="w-3.5 h-3.5 text-blue-600" />
              ) : (
                <Stethoscope className="w-3.5 h-3.5 text-emerald-600" />
              )}
              <span className="text-xs uppercase opacity-80">{isMedMode ? "M3" : "D3"}:</span>
              <span>
                {fourthHopLinks.length}{" "}
                {isMedMode
                  ? fourthHopLinks.length === 1 ? "Medicine" : "Medicines"
                  : fourthHopLinks.length === 1 ? "Disease" : "Diseases"}
              </span>
            </div>
          </div>

          {/* Root Node Controls (Rename & Delete) */}
          {selectedItem && (
            <div className="flex items-center gap-2">
              {!editing ? (
                <>
                  <button
                    type="button"
                    onClick={startEdit}
                    className="px-3 py-1.5 text-xs font-bold border border-slate-300 rounded-lg bg-white hover:bg-slate-100 text-slate-700 transition shadow-xs"
                    title={`Rename root ${type} "${selectedItem.name}"`}
                  >
                    Rename Root
                  </button>
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="px-3 py-1.5 text-xs font-bold border border-rose-200 rounded-lg bg-white hover:bg-rose-50 text-rose-600 transition shadow-xs"
                    title={`Delete root ${type} "${selectedItem.name}"`}
                  >
                    Delete Root
                  </button>
                </>
              ) : (
                <div className="flex items-center gap-2">
                  <input
                    autoFocus
                    value={editingName ?? ""}
                    onChange={(e) => setEditingName(e.target.value)}
                    style={{ backgroundColor: "rgb(118 213 133 / 54%)" }}
                    className="px-3 py-1.5 text-xs font-bold border-2 border-emerald-500 rounded-lg text-slate-900 focus:outline-none shadow-inner"
                  />
                  <button
                    type="button"
                    onClick={saveName}
                    className="px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded-lg text-xs font-bold transition shadow-xs"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={cancelEdit}
                    className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 transition"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 5-Column Horizontal Scrollable Layout: M1 -> D1 -> M2 -> D2 -> M3 (or D1 -> M1 -> D2 -> M2 -> D3) */}
        <div className="horizontal-scroll-container pb-4 pt-1 w-full min-w-0 max-w-full">
          <div className="flex gap-5 min-w-[2480px] w-max">
            {/* Column 1: Selector & Matches (M1 or D1) */}
            <div className="w-[480px] min-w-[480px] shrink-0 flex flex-col">
            {/* Primary Selector Toggle [ Diseases | Medicines ] */}
            <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-300 mb-3.5 shadow-inner">
              <button
                type="button"
                onClick={() => {
                  setType("disease");
                  setSelectedId(null);
                  setQuery("");
                }}
                className={`flex-1 py-2 rounded-lg font-bold text-base transition flex items-center justify-center gap-1.5 ${
                  !isMedMode
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Stethoscope className="w-4 h-4" />
                <span>Diseases</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setType("medicine");
                  setSelectedId(null);
                  setQuery("");
                }}
                className={`flex-1 py-2 rounded-lg font-bold text-base transition flex items-center justify-center gap-1.5 ${
                  isMedMode
                    ? "bg-blue-600 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Pill className="w-4 h-4" />
                <span>Medicines</span>
              </button>
            </div>

            <div className="flex items-center justify-between mb-2">
              <label className="text-base font-bold text-slate-800 flex items-center justify-between flex-1 pr-2">
                <span>{isMedMode ? "M1: Filter Medicines" : "D1: Filter Diseases"}</span>
                <span className="text-sm font-semibold text-slate-500">
                  {matches.length} found
                </span>
              </label>
              <button
                type="button"
                onClick={() => {
                  openExpandedColumn(1);
                }}
                className="px-2.5 py-1 text-xs font-black text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg flex items-center gap-1.5 transition shadow-xs shrink-0"
                title="Expand Column 1 into enlarged flow window"
              >
                <Maximize2 className="w-3.5 h-3.5 text-slate-600" />
                <span>Expand</span>
              </button>
            </div>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${type === "medicine" ? "medicines" : "diseases"}...`}
              style={{ backgroundColor: "rgb(85 185 105 / 65%)" }}
              className="w-full px-4 py-3.5 border-2 border-emerald-600 rounded-xl focus:ring-2 focus:ring-emerald-500 text-slate-950 text-lg font-black placeholder-slate-800 shadow-sm transition"
            />
            <ul className="mt-2.5 max-h-80 overflow-y-auto border border-slate-200 rounded-xl bg-white divide-y shadow-sm flex-1">
              {visibleMatches.map((m) => {
                const isSelected = selectedId === m.id;
                return (
                  <li
                    key={m.id}
                    onClick={() => handleSelectRoot(m.id)}
                    className={`px-4 py-3.5 cursor-pointer text-lg transition flex items-start justify-between gap-2 ${
                      isSelected
                        ? isMedMode
                          ? "bg-blue-100 font-black text-blue-950 border-l-4 border-blue-600"
                          : "bg-emerald-100 font-black text-emerald-950 border-l-4 border-emerald-600"
                        : "hover:bg-slate-50 text-slate-900 font-bold"
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      {isMedMode ? (
                        <Pill className="w-5 h-5 text-blue-500 shrink-0 mt-1" />
                      ) : (
                        <Stethoscope className="w-5 h-5 text-emerald-500 shrink-0 mt-1" />
                      )}
                      <span title={m.name} className="break-words whitespace-normal leading-snug font-bold text-lg">{m.name}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 mt-0.5">
                      {isSelected && (
                        <span
                          className={`text-xs text-white font-black px-2.5 py-1 rounded-md shrink-0 ${
                            isMedMode ? "bg-blue-600" : "bg-emerald-600"
                          }`}
                        >
                          Root {isMedMode ? "M1" : "D1"}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={(e) =>
                          handleOpenInspector(
                            {
                              id: m.id,
                              name: m.name,
                              type: type,
                              kingdom: isMedMode ? (m as Medicine).kingdom : undefined,
                            },
                            e
                          )
                        }
                        className="p-1.5 text-xs font-bold border border-slate-300 rounded-lg hover:bg-slate-100 text-slate-700 bg-white transition shadow-xs flex items-center justify-center shrink-0"
                        title={`Manage, edit, or delete "${m.name}"`}
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5 text-slate-600" />
                      </button>
                    </div>
                  </li>
                );
              })}
              {matches.length > DISPLAY_LIMIT && (
                <li className="px-4 py-2.5 text-center text-xs text-slate-500 bg-slate-50 font-medium">
                  Showing top {DISPLAY_LIMIT} of {matches.length.toLocaleString()} {type}s. Type to filter...
                </li>
              )}
              {matches.length === 0 && (
                <li className="px-4 py-8 text-center text-sm text-slate-400 italic">
                  No matching {type}s found.
                </li>
              )}
            </ul>
          </div>

          {/* Column 2: 1st Hop (D1 if Medicine, M1 if Disease) */}
          <div className="w-[480px] min-w-[480px] shrink-0 flex flex-col">
            {/* Desktop alignment spacer */}
            <div className="hidden lg:block h-[54px]" />

            <div className="flex items-center justify-between mb-2">
              <label className="text-base font-bold text-slate-800 flex items-center gap-2">
                <span
                  className={`w-3 h-3 rounded-full shrink-0 ${
                    isMedMode ? "bg-emerald-500" : "bg-blue-500"
                  }`}
                />
                <span>{isMedMode ? "D1: Linked Diseases" : "M1: Linked Medicines"}</span>
              </label>
              <div className="flex items-center gap-2">
                {selectedItem && (
                  <span
                    className={`text-xs font-bold px-2.5 py-0.5 rounded-full border shrink-0 flex items-center gap-1 ${
                      isMedMode
                        ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                        : "bg-blue-100 text-blue-800 border-blue-300"
                    }`}
                  >
                    {isMedMode ? <Stethoscope className="w-3 h-3" /> : <Pill className="w-3 h-3" />}
                    <span>{firstHopLinks.length}</span>
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setExpandedColumn(2);
                    setModalSearch("");
                  }}
                  className="px-2.5 py-1 text-xs font-black text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg flex items-center gap-1.5 transition shadow-xs shrink-0"
                  title="Expand Column 2 into enlarged flow window"
                >
                  <Maximize2 className="w-3.5 h-3.5 text-slate-600" />
                  <span>Expand</span>
                </button>
              </div>
            </div>

            <ul className="max-h-80 overflow-y-auto border border-slate-200 rounded-xl bg-white divide-y shadow-sm flex-1">
              {selectedItem ? (
                firstHopLinks.length === 0 ? (
                  <li className="px-4 py-8 text-center text-sm text-slate-400 italic">
                    No 1st-hop links found (orphan node).
                  </li>
                ) : (
                  firstHopLinks.map((item) => {
                    const isSelectedD1 = item.id === firstHopSelectedId;

                    return (
                      <li
                        key={item.id}
                        onClick={() => setFirstHopSelectedId(item.id)}
                        className={`px-4 py-3.5 cursor-pointer flex items-start justify-between gap-2 transition text-base group ${
                          isSelectedD1
                            ? isMedMode
                              ? "bg-emerald-100/90 border-l-4 border-emerald-600 text-emerald-950 font-black shadow-xs"
                              : "bg-blue-100/90 border-l-4 border-blue-600 text-blue-950 font-black shadow-xs"
                            : isMedMode
                            ? "hover:bg-emerald-50/70 text-slate-900 font-bold"
                            : "hover:bg-blue-50/70 text-slate-900 font-bold"
                        }`}
                        title={`Click to select "${item.name}" and view ${isMedMode ? "M2" : "D2"}`}
                      >
                        <div className="flex items-start gap-2 min-w-0 flex-1">
                          {isMedMode ? (
                            <Stethoscope
                              className={`w-4 h-4 shrink-0 mt-1 ${
                                isSelectedD1 ? "text-emerald-700" : "text-emerald-500"
                              }`}
                            />
                          ) : (
                            <Pill
                              className={`w-4 h-4 shrink-0 mt-1 ${
                                isSelectedD1 ? "text-blue-700" : "text-blue-500"
                              }`}
                            />
                          )}
                          <span className="break-words whitespace-normal leading-snug font-bold">{item.name}</span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 mt-0.5">
                          {isSelectedD1 ? (
                            <span
                              className={`text-[11px] font-extrabold px-2 py-0.5 rounded-md flex items-center gap-1 ${
                                isMedMode ? "bg-emerald-600 text-white" : "bg-blue-600 text-white"
                              }`}
                            >
                              <span>{isMedMode ? "D1" : "M1"}</span>
                              <ChevronRight className="w-3 h-3" />
                            </span>
                          ) : (
                            <span
                              className={`hidden group-hover:inline-flex text-[11px] font-bold px-2 py-0.5 rounded-md border items-center gap-1 ${
                                isMedMode
                                  ? "text-emerald-700 bg-emerald-50 border-emerald-200"
                                  : "text-blue-700 bg-blue-50 border-blue-200"
                              }`}
                            >
                              <span>Select</span>
                              <ChevronRight className="w-3 h-3" />
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={(e) =>
                              handleOpenInspector(
                                {
                                  id: item.id,
                                  name: item.name,
                                  type: isMedMode ? "disease" : "medicine",
                                  kingdom: !isMedMode ? (item as Medicine).kingdom : undefined,
                                },
                                e
                              )
                            }
                            className="p-1.5 text-xs border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-100 bg-white transition shrink-0 font-bold shadow-xs flex items-center justify-center"
                            title={`Manage, edit, or delete "${item.name}"`}
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-600" />
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleUnlink(item.id, item.name);
                            }}
                            className="px-2.5 py-1 text-xs border border-rose-200 text-rose-600 rounded-lg hover:bg-rose-50 transition shrink-0 font-bold shadow-xs"
                            title={`Unlink "${item.name}"`}
                          >
                            Unlink
                          </button>
                        </div>
                      </li>
                    );
                  })
                )
              ) : (
                <li className="px-4 py-8 text-center text-sm text-slate-400 italic">
                  Select a root entity in Column 1.
                </li>
              )}
            </ul>
          </div>

          {/* Column 3: 2nd Hop (M2 if Medicine, D2 if Disease) */}
          <div className="w-[480px] min-w-[480px] shrink-0 flex flex-col">
            {/* Desktop alignment spacer */}
            <div className="hidden lg:block h-[54px]" />

            <div className="flex items-center justify-between mb-2">
              <label className="text-base font-bold text-slate-800 flex items-center gap-2">
                <span
                  className={`w-3 h-3 rounded-full shrink-0 ${
                    isMedMode ? "bg-blue-500" : "bg-emerald-500"
                  }`}
                />
                <span>
                  {isMedMode ? "M2: Linked Medicines" : "D2: Linked Diseases"}
                </span>
              </label>
              <div className="flex items-center gap-2">
                {firstHopItem && (
                  <span
                    className={`text-xs font-bold px-2.5 py-0.5 rounded-full border shrink-0 flex items-center gap-1 ${
                      isMedMode
                        ? "bg-blue-100 text-blue-800 border-blue-200"
                        : "bg-emerald-100 text-emerald-800 border-emerald-200"
                    }`}
                  >
                    {isMedMode ? <Pill className="w-3 h-3" /> : <Stethoscope className="w-3 h-3" />}
                    <span>{secondHopLinks.length}</span>
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setExpandedColumn(3);
                    setModalSearch("");
                  }}
                  className="px-2.5 py-1 text-xs font-black text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg flex items-center gap-1.5 transition shadow-xs shrink-0"
                  title="Expand Column 3 into enlarged flow window"
                >
                  <Maximize2 className="w-3.5 h-3.5 text-slate-600" />
                  <span>Expand</span>
                </button>
              </div>
            </div>

            <ul className="max-h-80 overflow-y-auto border border-slate-200 rounded-xl bg-white divide-y shadow-sm flex-1">
              {!selectedItem ? (
                <li className="px-4 py-8 text-center text-sm text-slate-400 italic">
                  Select a root in Column 1 to view {isMedMode ? "M2" : "D2"}.
                </li>
              ) : !firstHopItem ? (
                <li className="px-4 py-8 text-center text-sm text-slate-400 italic">
                  Select an item in Column 2 to view its connections.
                </li>
              ) : secondHopLinks.length === 0 ? (
                <li className="px-4 py-8 text-center text-sm text-slate-400 italic">
                  No connections found for "{firstHopItem.name}".
                </li>
              ) : (
                secondHopLinks.map((item) => {
                  const isSelectedM2 = item.id === secondHopSelectedId;
                  const isRootMatch = item.id === selectedId;

                  return (
                    <li
                      key={item.id}
                      onClick={() => setSecondHopSelectedId(item.id)}
                      className={`px-4 py-3.5 cursor-pointer flex items-start justify-between gap-2 transition text-base group ${
                        isSelectedM2
                          ? isMedMode
                            ? "bg-blue-100/90 border-l-4 border-blue-600 text-blue-950 font-black shadow-xs"
                            : "bg-emerald-100/90 border-l-4 border-emerald-600 text-emerald-950 font-black shadow-xs"
                          : isMedMode
                          ? "hover:bg-blue-50/80 text-slate-900 font-bold"
                          : "hover:bg-emerald-50/80 text-slate-900 font-bold"
                      }`}
                      title={`Click to view ${isMedMode ? "D2" : "M2"} for "${item.name}"`}
                    >
                      <div className="flex items-start gap-2 min-w-0 flex-1 flex-wrap">
                        {isMedMode ? (
                          <Pill
                            className={`w-4 h-4 shrink-0 mt-1 ${
                              isSelectedM2 ? "text-blue-700" : "text-blue-500"
                            }`}
                          />
                        ) : (
                          <Stethoscope
                            className={`w-4 h-4 shrink-0 mt-1 ${
                              isSelectedM2 ? "text-emerald-700" : "text-emerald-500"
                            }`}
                          />
                        )}
                        <span className="break-words whitespace-normal leading-snug font-bold flex-1 min-w-0">{item.name}</span>
                        {isRootMatch && (
                          <span className="text-[10px] bg-slate-200 text-slate-700 px-1.5 py-0.2 rounded font-normal shrink-0 mt-0.5">
                            Root {isMedMode ? "M1" : "D1"}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 mt-0.5">
                        {isSelectedM2 ? (
                          <span
                            className={`text-[11px] font-extrabold px-2 py-0.5 rounded-md flex items-center gap-1 ${
                              isMedMode ? "bg-blue-600 text-white" : "bg-emerald-600 text-white"
                            }`}
                          >
                            <span>{isMedMode ? "M2" : "D2"}</span>
                            <ChevronRight className="w-3 h-3" />
                          </span>
                        ) : (
                          <span
                            className={`hidden group-hover:inline-flex text-[11px] font-bold px-2 py-0.5 rounded-md border items-center gap-1 transition ${
                              isMedMode
                                ? "text-blue-700 bg-blue-50 border-blue-200"
                                : "text-emerald-700 bg-emerald-50 border-emerald-200"
                            }`}
                          >
                            <span>View {isMedMode ? "D2" : "M2"}</span>
                            <ChevronRight className="w-3 h-3" />
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={(e) =>
                            handleOpenInspector(
                              {
                                id: item.id,
                                name: item.name,
                                type: isMedMode ? "medicine" : "disease",
                                kingdom: isMedMode ? (item as Medicine).kingdom : undefined,
                              },
                              e
                            )
                          }
                          className="p-1.5 text-xs border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-100 bg-white transition shrink-0 font-bold shadow-xs flex items-center justify-center"
                          title={`Manage, edit, or delete "${item.name}"`}
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5 text-slate-600" />
                        </button>
                      </div>
                    </li>
                  );
                })
              )}
            </ul>
          </div>

          {/* Column 4: 3rd Hop (D2 if Medicine, M2 if Disease) - Interactive */}
          <div className="w-[480px] min-w-[480px] shrink-0 flex flex-col">
            {/* Desktop alignment spacer */}
            <div className="hidden lg:block h-[54px]" />

            <div className="flex items-center justify-between mb-2">
              <label className="text-base font-bold text-slate-800 flex items-center gap-2">
                <span
                  className={`w-3 h-3 rounded-full shrink-0 ${
                    isMedMode ? "bg-emerald-500" : "bg-blue-500"
                  }`}
                />
                <span>
                  {isMedMode ? "D2: Linked Diseases" : "M2: Linked Medicines"}
                </span>
              </label>
              <div className="flex items-center gap-2">
                {secondHopItem && (
                  <span
                    className={`text-xs font-bold px-2.5 py-0.5 rounded-full border shrink-0 flex items-center gap-1 ${
                      isMedMode
                        ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                        : "bg-blue-100 text-blue-800 border-blue-200"
                    }`}
                  >
                    {isMedMode ? <Stethoscope className="w-3 h-3" /> : <Pill className="w-3 h-3" />}
                    <span>{thirdHopLinks.length}</span>
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setExpandedColumn(4);
                    setModalSearch("");
                  }}
                  className="px-2.5 py-1 text-xs font-black text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg flex items-center gap-1.5 transition shadow-xs shrink-0"
                  title="Expand Column 4 into enlarged flow window"
                >
                  <Maximize2 className="w-3.5 h-3.5 text-slate-600" />
                  <span>Expand</span>
                </button>
              </div>
            </div>

            <ul className="max-h-80 overflow-y-auto border border-slate-200 rounded-xl bg-white divide-y shadow-sm flex-1">
              {!selectedItem ? (
                <li className="px-4 py-8 text-center text-sm text-slate-400 italic">
                  Select a root in Column 1 to view {isMedMode ? "D2" : "M2"}.
                </li>
              ) : !secondHopItem ? (
                <li className="px-4 py-8 text-center text-sm text-slate-400 italic">
                  Select an item in Column 3 to view its {isMedMode ? "D2" : "M2"} connections.
                </li>
              ) : thirdHopLinks.length === 0 ? (
                <li className="px-4 py-8 text-center text-sm text-slate-400 italic">
                  No connections found for "{secondHopItem.name}".
                </li>
              ) : (
                thirdHopLinks.map((item) => {
                  const isSelectedD2 = item.id === thirdHopSelectedId;
                  const isD1Match = item.id === firstHopSelectedId;

                  return (
                    <li
                      key={item.id}
                      onClick={() => setThirdHopSelectedId(item.id)}
                      className={`px-4 py-3.5 cursor-pointer flex items-start justify-between gap-2 transition text-base group ${
                        isSelectedD2
                          ? isMedMode
                            ? "bg-emerald-100/90 border-l-4 border-emerald-600 text-emerald-950 font-black shadow-xs"
                            : "bg-blue-100/90 border-l-4 border-blue-600 text-blue-950 font-black shadow-xs"
                          : isMedMode
                          ? "hover:bg-emerald-50/80 text-slate-900 font-bold"
                          : "hover:bg-blue-50/80 text-slate-900 font-bold"
                      }`}
                      title={`Click to view ${isMedMode ? "M3" : "D3"} for "${item.name}"`}
                    >
                      <div className="flex items-start gap-2 min-w-0 flex-1 flex-wrap">
                        {isMedMode ? (
                          <Stethoscope
                            className={`w-4 h-4 shrink-0 mt-1 ${
                              isSelectedD2 ? "text-emerald-700" : "text-emerald-500"
                            }`}
                          />
                        ) : (
                          <Pill
                            className={`w-4 h-4 shrink-0 mt-1 ${
                              isSelectedD2 ? "text-blue-700" : "text-blue-500"
                            }`}
                          />
                        )}
                        <span className="break-words whitespace-normal leading-snug font-bold flex-1 min-w-0">{item.name}</span>
                        {isD1Match && (
                          <span className="text-[10px] bg-slate-200 text-slate-700 px-1.5 py-0.2 rounded font-normal shrink-0 mt-0.5">
                            Matches {isMedMode ? "D1" : "M1"}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 mt-0.5">
                        {isSelectedD2 ? (
                          <span
                            className={`text-[11px] font-extrabold px-2 py-0.5 rounded-md flex items-center gap-1 ${
                              isMedMode ? "bg-emerald-600 text-white" : "bg-blue-600 text-white"
                            }`}
                          >
                            <span>{isMedMode ? "D2" : "M2"}</span>
                            <ChevronRight className="w-3 h-3" />
                          </span>
                        ) : (
                          <span
                            className={`hidden group-hover:inline-flex text-[11px] font-bold px-2 py-0.5 rounded-md border items-center gap-1 transition ${
                              isMedMode
                                ? "text-emerald-700 bg-emerald-50 border-emerald-200"
                                : "text-blue-700 bg-blue-50 border-blue-200"
                            }`}
                          >
                            <span>View {isMedMode ? "M3" : "D3"}</span>
                            <ChevronRight className="w-3 h-3" />
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={(e) =>
                            handleOpenInspector(
                              {
                                id: item.id,
                                name: item.name,
                                type: isMedMode ? "disease" : "medicine",
                                kingdom: !isMedMode ? (item as Medicine).kingdom : undefined,
                              },
                              e
                            )
                          }
                          className="p-1.5 text-xs border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-100 bg-white transition shrink-0 font-bold shadow-xs flex items-center justify-center"
                          title={`Manage, edit, or delete "${item.name}"`}
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5 text-slate-600" />
                        </button>
                      </div>
                    </li>
                  );
                })
              )}
            </ul>
          </div>

          {/* Column 5: 4th Hop (M3 if Medicine, D3 if Disease) - Display Only */}
          <div className="w-[480px] min-w-[480px] shrink-0 flex flex-col">
            {/* Desktop alignment spacer */}
            <div className="hidden lg:block h-[54px]" />

            <div className="flex items-center justify-between mb-2">
              <label className="text-base font-bold text-slate-800 flex items-center gap-2">
                <span
                  className={`w-3 h-3 rounded-full shrink-0 ${
                    isMedMode ? "bg-blue-500" : "bg-emerald-500"
                  }`}
                />
                <span>
                  {isMedMode ? "M3: Linked Medicines" : "D3: Linked Diseases"}
                </span>
              </label>
              <div className="flex items-center gap-2">
                {thirdHopItem && (
                  <span
                    className={`text-xs font-bold px-2.5 py-0.5 rounded-full border shrink-0 flex items-center gap-1 ${
                      isMedMode
                        ? "bg-blue-100 text-blue-800 border-blue-200"
                        : "bg-emerald-100 text-emerald-800 border-emerald-200"
                    }`}
                  >
                    {isMedMode ? <Pill className="w-3 h-3" /> : <Stethoscope className="w-3 h-3" />}
                    <span>{fourthHopLinks.length}</span>
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setExpandedColumn(5);
                    setModalSearch("");
                  }}
                  className="px-2.5 py-1 text-xs font-black text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg flex items-center gap-1.5 transition shadow-xs shrink-0"
                  title="Expand Column 5 into enlarged flow window"
                >
                  <Maximize2 className="w-3.5 h-3.5 text-slate-600" />
                  <span>Expand</span>
                </button>
              </div>
            </div>

            <ul className="max-h-80 overflow-y-auto border border-slate-200 rounded-xl bg-white divide-y shadow-sm flex-1">
              {!selectedItem ? (
                <li className="px-4 py-8 text-center text-sm text-slate-400 italic">
                  Select a root in Column 1 to view {isMedMode ? "M3" : "D3"}.
                </li>
              ) : !thirdHopItem ? (
                <li className="px-4 py-8 text-center text-sm text-slate-400 italic">
                  Select an item in Column 4 to view its {isMedMode ? "M3" : "D3"} connections.
                </li>
              ) : fourthHopLinks.length === 0 ? (
                <li className="px-4 py-8 text-center text-sm text-slate-400 italic">
                  No connections found for "{thirdHopItem.name}".
                </li>
              ) : (
                fourthHopLinks.map((item) => {
                  const isRootMatch = item.id === selectedId;
                  const isM2Match = item.id === secondHopSelectedId;

                  return (
                    <li
                      key={item.id}
                      className={`px-4 py-3.5 flex items-start justify-between gap-2 text-base select-none font-bold ${
                        isMedMode
                          ? "bg-blue-50/50 hover:bg-blue-50 text-slate-900"
                          : "bg-emerald-50/50 hover:bg-emerald-50 text-slate-900"
                      }`}
                      title={
                        isRootMatch
                          ? `Matches Root ${isMedMode ? "M1" : "D1"}: "${item.name}"`
                          : isM2Match
                          ? `Matches ${isMedMode ? "M2" : "D2"}: "${item.name}"`
                          : `Connection for "${thirdHopItem.name}"`
                      }
                    >
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        {isMedMode ? (
                          <Pill className="w-4 h-4 text-blue-600 shrink-0 mt-1" />
                        ) : (
                          <Stethoscope className="w-4 h-4 text-emerald-600 shrink-0 mt-1" />
                        )}
                        <span className="break-words whitespace-normal leading-snug font-bold">{item.name}</span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 mt-0.5">
                        {isRootMatch ? (
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                              isMedMode
                                ? "bg-blue-200 text-blue-900"
                                : "bg-emerald-200 text-emerald-900"
                            }`}
                          >
                            Matches {isMedMode ? "M1" : "D1"}
                          </span>
                        ) : isM2Match ? (
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                              isMedMode
                                ? "bg-blue-100 text-blue-800 border border-blue-200"
                                : "bg-emerald-100 text-emerald-800 border border-emerald-200"
                            }`}
                          >
                            Matches {isMedMode ? "M2" : "D2"}
                          </span>
                        ) : (
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${
                              isMedMode
                                ? "bg-blue-100 text-blue-800 border border-blue-200"
                                : "bg-emerald-100 text-emerald-800 border border-emerald-200"
                            }`}
                          >
                            {isMedMode ? "M3" : "D3"}
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={(e) =>
                            handleOpenInspector(
                              {
                                id: item.id,
                                name: item.name,
                                type: isMedMode ? "medicine" : "disease",
                                kingdom: isMedMode ? (item as Medicine).kingdom : undefined,
                              },
                              e
                            )
                          }
                          className="p-1.5 text-xs border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-100 bg-white transition shrink-0 font-bold shadow-xs flex items-center justify-center"
                          title={`Manage, edit, or delete "${item.name}"`}
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5 text-slate-600" />
                        </button>
                      </div>
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        </div>
      </div>
      </Card>

      {/* Floating Window Modal: Enlarged Multi-Column Flow View */}
      {expandedColData && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-3 md:p-4 animate-fadeIn"
          onClick={() => setExpandedColumn(null)}
        >
          <div
            className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl border-2 border-slate-300 w-full max-w-[98vw] 2xl:max-w-[97vw] h-[95vh] max-h-[98vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Top Bar */}
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`p-2.5 rounded-2xl border text-white shadow-xs ${
                    expandedColData.isMedCol
                      ? "bg-blue-600 border-blue-700"
                      : "bg-emerald-600 border-emerald-700"
                  }`}
                >
                  {expandedColData.isMedCol ? (
                    <Pill className="w-6 h-6" />
                  ) : (
                    <Stethoscope className="w-6 h-6" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`text-xs font-black uppercase px-2.5 py-0.5 rounded-md border ${
                        expandedColData.isMedCol
                          ? "bg-blue-100 text-blue-900 border-blue-300"
                          : "bg-emerald-100 text-emerald-900 border-emerald-300"
                      }`}
                    >
                      Column {expandedColData.colNum} • {expandedColData.stepCode}
                    </span>
                    <h3 title={expandedColData.title} className="text-xl font-black text-slate-900 tracking-tight truncate">
                      {expandedColData.title}
                    </h3>
                    <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-slate-200 text-slate-800">
                      {expandedColData.filteredItems.length} of {expandedColData.rawItems.length} items
                    </span>
                  </div>
                  <p title={expandedColData.subtitle} className="text-xs font-semibold text-slate-500 mt-0.5 truncate">
                    {expandedColData.subtitle}
                  </p>
                </div>
              </div>

              {/* Quick Column Switchers & Minimize Button */}
              <div className="flex items-center gap-2 shrink-0">
                <div className="hidden sm:flex items-center bg-slate-200 p-1 rounded-xl gap-1 text-xs font-black">
                  {[1, 2, 3, 4, 5].map((col) => {
                    const isActive = expandedColumn === col;
                    const code =
                      col === 1
                        ? isMedMode ? "M1" : "D1"
                        : col === 2
                        ? isMedMode ? "D1" : "M1"
                        : col === 3
                        ? isMedMode ? "M2" : "D2"
                        : col === 4
                        ? isMedMode ? "D2" : "M2"
                        : isMedMode ? "M3" : "D3";
                    return (
                      <button
                        key={col}
                        type="button"
                        onClick={() => {
                          openExpandedColumn(col);
                        }}
                        className={`px-2.5 py-1 rounded-lg transition ${
                          isActive
                            ? "bg-slate-900 text-white shadow-xs"
                            : "text-slate-700 hover:text-slate-900 hover:bg-slate-300"
                        }`}
                        title={`Switch to Column ${col} (${code})`}
                      >
                        Col {col} ({code})
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setExpandedColumn(null)}
                  className="p-2 sm:px-3.5 sm:py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-extrabold text-sm flex items-center gap-1.5 transition shadow-xs"
                  title="Minimize window (Esc)"
                >
                  <Minimize2 className="w-4 h-4" />
                  <span className="hidden sm:inline">Minimize</span>
                </button>
              </div>
            </div>

            {/* Modal Filter Toolbar */}
            <div className="px-6 py-3 border-b border-slate-200 bg-white flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
              <div className="relative flex-1">
                <SearchIcon className="w-5 h-5 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  autoFocus
                  value={modalSearch}
                  onChange={(e) => setModalSearch(e.target.value)}
                  placeholder={`Filter among ${expandedColData.rawItems.length} items...`}
                  style={{ backgroundColor: "rgb(118 213 133 / 35%)" }}
                  className="w-full pl-12 pr-10 py-3 text-lg font-bold border-2 border-slate-300 rounded-xl text-slate-900 placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-purple-500 shadow-inner transition"
                />
                {modalSearch && (
                  <button
                    type="button"
                    onClick={() => setModalSearch("")}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-200"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Items per vertical column selector */}
              <div className="flex items-center gap-1.5 bg-slate-100 p-1.5 rounded-xl border border-slate-300 text-xs font-bold shrink-0 self-end sm:self-auto">
                <span className="text-slate-500 px-1 font-semibold">No. of Rows:</span>
                {[8, 10, 12, 15, 20].map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setItemsPerColumn(count)}
                    className={`px-2.5 py-1 rounded-lg transition font-black ${
                      itemsPerColumn === count
                        ? "bg-purple-700 text-white shadow-xs"
                        : "text-slate-700 hover:text-slate-900 hover:bg-slate-200"
                    }`}
                  >
                    {count}
                  </button>
                ))}
              </div>
            </div>

            {/* Main Expanded Flow: Vertical columns flowing from left to right */}
            <div
              className="flex-1 overflow-x-auto overflow-y-auto p-4 sm:p-5 bg-slate-100/70 horizontal-scroll-container"
              onWheel={(e) => {
                if (
                  e.deltaY !== 0 &&
                  e.currentTarget.scrollHeight <= e.currentTarget.clientHeight
                ) {
                  e.currentTarget.scrollLeft += e.deltaY;
                }
              }}
            >
              {expandedColData.filteredItems.length === 0 ? (
                <div className="py-20 text-center flex flex-col items-center justify-center text-slate-400">
                  <SearchIcon className="w-12 h-12 mb-3 text-slate-300" />
                  <p className="text-lg font-bold text-slate-700">
                    {modalSearch
                      ? `No items matching "${modalSearch}" in this column`
                      : "No items available in this column"}
                  </p>
                  {modalSearch && (
                    <button
                      type="button"
                      onClick={() => setModalSearch("")}
                      className="mt-3 px-4 py-1.5 text-sm font-bold bg-white border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 transition"
                    >
                      Clear Search
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex gap-3 items-start w-max min-w-full pb-3">
                  {itemColumns.map((col, colIdx) => (
                    <div
                      key={colIdx}
                      className="w-[280px] sm:w-[320px] min-w-[280px] sm:min-w-[320px] shrink-0 flex flex-col gap-2"
                    >
                      <div className="text-[11px] font-black uppercase text-slate-500 px-1 py-0.5 flex items-center justify-between border-b border-slate-200/80 pb-1">
                        <span className="flex items-center gap-1.5 text-slate-600">
                          <span className="w-1.5 h-1.5 rounded-full bg-purple-500" />
                          <span>Col {colIdx + 1}</span>
                        </span>
                        <span className="text-[10px] text-slate-400 font-bold">
                          #{colIdx * itemsPerColumn + 1}–#{colIdx * itemsPerColumn + col.length}
                        </span>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        {col.map((item) => {
                          const isSelected = item.id === expandedColData.selectedItemId;
                          const linkCount = linkCounts.get(item.id) || 0;

                          // Check special match badges for hops
                          const isRootMatch =
                            expandedColData.colNum > 1 && item.id === selectedId;
                          const isFirstHopMatch =
                            expandedColData.colNum > 2 && item.id === firstHopSelectedId;
                          const isSecondHopMatch =
                            expandedColData.colNum > 3 && item.id === secondHopSelectedId;

                          return (
                            <div
                              key={item.id}
                              onClick={() => expandedColData.onSelect?.(item.id)}
                              className={`px-2.5 py-1.5 rounded-lg border transition-all flex flex-col justify-between gap-1 shadow-xs group ${
                                expandedColData.onSelect
                                  ? "cursor-pointer hover:shadow-sm transform hover:-translate-y-0.5"
                                  : "cursor-default"
                              } ${
                                isSelected
                                  ? expandedColData.isMedCol
                                    ? "bg-blue-600 border-blue-700 text-white shadow-xs ring-2 ring-blue-300"
                                    : "bg-emerald-600 border-emerald-700 text-white shadow-xs ring-2 ring-emerald-300"
                                  : expandedColData.isMedCol
                                  ? "bg-white hover:bg-blue-50/70 border-slate-200 hover:border-blue-300 text-slate-900"
                                  : "bg-white hover:bg-emerald-50/70 border-slate-200 hover:border-emerald-300 text-slate-900"
                              }`}
                            >
                              <div className="flex items-start justify-between gap-1.5 min-w-0">
                                <div className="flex items-start gap-1.5 min-w-0 flex-1">
                                  {expandedColData.isMedCol ? (
                                    <Pill
                                      className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                                        isSelected ? "text-white" : "text-blue-500"
                                      }`}
                                    />
                                  ) : (
                                    <Stethoscope
                                      className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                                        isSelected ? "text-white" : "text-emerald-500"
                                      }`}
                                    />
                                  )}
                                  <span
                                    className={`text-xs sm:text-sm font-bold break-words whitespace-normal leading-snug ${
                                      isSelected ? "text-white" : "text-slate-900"
                                    }`}
                                    title={item.name}
                                  >
                                    {item.name}
                                  </span>
                                </div>

                                {isSelected && (
                                  <span className="shrink-0 p-0.5 bg-white text-slate-900 rounded-full shadow-xs">
                                    <Check className="w-3 h-3" />
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center justify-between text-[10px] font-bold pt-0.5 border-t border-black/5 leading-none">
                                <span
                                  className={`text-[10px] font-bold ${
                                    isSelected ? "text-white/80" : "text-slate-500"
                                  }`}
                                >
                                  {linkCount} {linkCount === 1 ? "link" : "links"}
                                </span>

                                <div className="flex items-center gap-1 shrink-0">
                                  {isRootMatch && (
                                    <span
                                      className={`text-[9px] px-1 py-0.5 rounded font-black uppercase tracking-tight ${
                                        isSelected
                                          ? "bg-white/20 text-white"
                                          : "bg-purple-100 text-purple-800 border border-purple-200"
                                      }`}
                                    >
                                      Root {isMedMode ? "M1" : "D1"}
                                    </span>
                                  )}
                                  {isFirstHopMatch && !isRootMatch && (
                                    <span
                                      className={`text-[9px] px-1 py-0.5 rounded font-black uppercase tracking-tight ${
                                        isSelected
                                          ? "bg-white/20 text-white"
                                          : "bg-blue-100 text-blue-800 border border-blue-200"
                                      }`}
                                    >
                                      Matches {isMedMode ? "D1" : "M1"}
                                    </span>
                                  )}
                                  {isSecondHopMatch && !isRootMatch && !isFirstHopMatch && (
                                    <span
                                      className={`text-[9px] px-1 py-0.5 rounded font-black uppercase tracking-tight ${
                                        isSelected
                                          ? "bg-white/20 text-white"
                                          : "bg-emerald-100 text-emerald-800 border border-emerald-200"
                                      }`}
                                    >
                                      Matches {isMedMode ? "M2" : "D2"}
                                    </span>
                                  )}

                                  <button
                                    type="button"
                                    onClick={(e) =>
                                      handleOpenInspector(
                                        {
                                          id: item.id,
                                          name: item.name,
                                          type: expandedColData.isMedCol ? "medicine" : "disease",
                                          kingdom: expandedColData.isMedCol ? (item as Medicine).kingdom : undefined,
                                        },
                                        e
                                      )
                                    }
                                    className={`p-1 rounded transition ml-0.5 ${
                                      isSelected
                                        ? "text-white/90 hover:text-white hover:bg-white/20"
                                        : "text-slate-400 hover:text-slate-800 hover:bg-slate-200"
                                    }`}
                                    title={`Manage, edit, or delete "${item.name}"`}
                                  >
                                    <SlidersHorizontal className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}

                  {/* End Load More Column if unfiltered and exceeds modalLimit */}
                  {!modalSearch.trim() &&
                    expandedColData.filteredItems.length > modalLimit && (
                      <div className="w-[280px] sm:w-[320px] min-w-[280px] sm:min-w-[320px] shrink-0 self-stretch min-h-[280px] flex flex-col items-center justify-center p-4 bg-white/80 rounded-xl border-2 border-dashed border-slate-300 text-center gap-2.5">
                        <p className="text-xs font-bold text-slate-600">
                          Showing {modalLimit} of {expandedColData.filteredItems.length} items
                        </p>
                        <button
                          type="button"
                          onClick={() => setModalLimit((prev) => prev + 300)}
                          className="w-full py-2 px-3 bg-white border border-slate-300 hover:border-slate-400 text-slate-800 text-xs font-black rounded-lg shadow-xs transition"
                        >
                          + Load Next 300
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setModalLimit(expandedColData.filteredItems.length)
                          }
                          className="w-full py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white text-xs font-black rounded-lg shadow-xs transition"
                        >
                          Show All ({expandedColData.filteredItems.length})
                        </button>
                      </div>
                    )}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3 border-t border-slate-200 bg-white flex items-center justify-between text-sm text-slate-500 font-bold shrink-0">
              <span>
                Click any element to select it • Press <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded text-xs font-mono">Esc</kbd> or Minimize to return
              </span>
              <button
                type="button"
                onClick={() => setExpandedColumn(null)}
                className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-black text-sm rounded-xl transition shadow-sm"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Slide-Over Entity Inspector Drawer for Any Node */}
      {inspectedNode && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex justify-end animate-fadeIn"
          onClick={() => setInspectedNode(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="h-full flex shadow-2xl"
          >
            <GraphInspectorDrawer
              node={inspectedNode}
              onClose={() => setInspectedNode(null)}
              onInspectNode={handleInspectFromDrawer}
              medicines={meds}
              diseases={ills}
              links={links}
              history={inspectorHistory}
              onBackHistory={handleBackHistory}
              onSetAsRoot={handleSetAsRootFromDrawer}
            />
          </div>
        </div>
      )}
    </div>
  );
}
