import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Calendar,
  CalendarPlus,
  Filter,
  Hash,
  Pill,
  Plus,
  Minus,
  Stethoscope,
  UserCheck,
} from "lucide-react";
import { toast } from "react-toastify";
import {
  useGetPatientsQuery,
  useUpsertVisitMutation,
  useDeleteVisitMutation,
} from "../api/patientApi";
import {
  useAddDiseaseMutation as useAddMapperDiseaseMutation,
  useUpdateDiseaseMutation as useUpdateMapperDiseaseMutation,
  useGetDiseasesQuery as useGetMapperDiseasesQuery,
  useGetLinksQuery as useGetMapperLinksQuery,
  useGetMedicinesQuery as useGetMapperMedicinesQuery,
} from "../api/api";
import {
  useAddDiseaseMutation as useAddTipsDiseaseMutation,
  useUpdateDiseaseMutation as useUpdateTipsDiseaseMutation,
  useGetDiseasesQuery as useGetTipsDiseasesQuery,
  useGetLinksQuery as useGetTipsLinksQuery,
  useGetMedicinesQuery as useGetTipsMedicinesQuery,
} from "../api/tipsApi";
import {
  Kingdom,
  KnowledgeSource,
  Patient,
  PendingFilterImport,
  VisitPrescription,
  VisitSymptomRef,
} from "../types";
import {
  clearVisitDraft,
  formatDisplayDate,
  getLocalDateISO,
  mergeVisitSymptoms,
  readVisitDraft,
  resolvePrescriptionKingdom,
} from "../utils/patientHelpers";
import { RemedyFilterMode } from "../components/shared/RemedyFilterFinder";
import KingdomBadge from "../components/shared/KingdomBadge";
import PatientDirectory from "../components/patient/PatientDirectory";
import PatientVisitEditor from "../components/patient/PatientVisitEditor";
import PatientFilterView from "../components/patient/PatientFilterView";

export default function Patients(): JSX.Element {
  const { data: patients = [], isLoading } = useGetPatientsQuery();
  const [upsertVisit, { isLoading: isSavingVisit }] = useUpsertVisitMutation();
  const [deleteVisit] = useDeleteVisitMutation();

  // Mapper & Tips knowledge bases
  const { data: mapperMeds = [] } = useGetMapperMedicinesQuery();
  const { data: mapperDiseases = [] } = useGetMapperDiseasesQuery();
  const { data: mapperLinks = [] } = useGetMapperLinksQuery();
  const [addMapperDisease] = useAddMapperDiseaseMutation();
  const [updateMapperDisease] = useUpdateMapperDiseaseMutation();

  const { data: tipsMeds = [] } = useGetTipsMedicinesQuery();
  const { data: tipsDiseases = [] } = useGetTipsDiseasesQuery();
  const { data: tipsLinks = [] } = useGetTipsLinksQuery();
  const [addTipsDisease] = useAddTipsDiseaseMutation();
  const [updateTipsDisease] = useUpdateTipsDiseaseMutation();

  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(
    null
  );
  const [selectedVisitDate, setSelectedVisitDate] = useState<string>(
    getLocalDateISO()
  );
  const [patientSubTab, setPatientSubTab] = useState<"symptoms" | "filter">(
    "symptoms"
  );
  const [knowledgeSource, setKnowledgeSource] =
    useState<KnowledgeSource>("mapper");
  const [newVisitDateInput, setNewVisitDateInput] = useState<string>(
    getLocalDateISO()
  );

  const location = useLocation();
  const navigate = useNavigate();

  const [pendingFilter, setPendingFilter] = useState<PendingFilterImport | null>(
    () => {
      const state = location.state as {
        pendingFilter?: PendingFilterImport;
      } | null;
      return state?.pendingFilter || null;
    }
  );
  const [initialFilterConfig, setInitialFilterConfig] = useState<{
    filterMode?: RemedyFilterMode;
    entryNames?: string[];
    selectedKingdom?: "all" | Kingdom;
    importKey?: number;
  }>();

  // Pick up pendingFilter if navigated here while already mounted, and clear router state
  useEffect(() => {
    const state = location.state as {
      pendingFilter?: PendingFilterImport;
    } | null;
    if (state?.pendingFilter) {
      setPendingFilter(state.pendingFilter);
      setSelectedPatientId(null);
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.state, location.pathname, navigate]);

  const selectedPatient: Patient | null = useMemo(
    () => patients.find((p) => p.id === selectedPatientId) || null,
    [patients, selectedPatientId]
  );

  // Visits sorted chronologically ascending to assign Visit #1..#N
  const chronologicalVisits = useMemo(() => {
    if (!selectedPatient) return [];
    return [...selectedPatient.visits].sort((a, b) =>
      a.date.localeCompare(b.date)
    );
  }, [selectedPatient]);

  // Display newest first in sidebar
  const displayVisits = useMemo(
    () => [...chronologicalVisits].reverse(),
    [chronologicalVisits]
  );

  const activeVisit = useMemo(
    () =>
      chronologicalVisits.find((v) => v.date === selectedVisitDate) ||
      undefined,
    [chronologicalVisits, selectedVisitDate]
  );

  // Overlay any unsaved local draft onto activeVisit when viewing Filter View
  const effectiveActiveVisit = useMemo(() => {
    if (!selectedPatient) return activeVisit;
    const draft = readVisitDraft(selectedPatient.id, selectedVisitDate);
    if (!draft) return activeVisit;
    return {
      date: selectedVisitDate,
      activeSymptoms: draft.activeSymptoms,
      addedSymptoms: activeVisit?.addedSymptoms || [],
      removedSymptoms: activeVisit?.removedSymptoms || [],
      notes: draft.notes,
      prescriptions: activeVisit?.prescriptions || [],
      updatedAt: new Date(draft.updatedAt).toISOString(),
    };
  }, [selectedPatient, selectedVisitDate, activeVisit, patientSubTab]);

  // Previous visit strictly before selectedVisitDate
  const previousVisit = useMemo(() => {
    const prior = chronologicalVisits.filter(
      (v) => v.date < selectedVisitDate
    );
    return prior.length > 0 ? prior[prior.length - 1] : undefined;
  }, [chronologicalVisits, selectedVisitDate]);

  const currentVisitNumber = useMemo(() => {
    if (!activeVisit) return chronologicalVisits.length + 1;
    const idx = chronologicalVisits.findIndex(
      (v) => v.date === activeVisit.date
    );
    return idx >= 0 ? idx + 1 : chronologicalVisits.length + 1;
  }, [activeVisit, chronologicalVisits]);

  const activeMeds = knowledgeSource === "mapper" ? mapperMeds : tipsMeds;
  const activeDiseases =
    knowledgeSource === "mapper" ? mapperDiseases : tipsDiseases;
  const activeLinks = knowledgeSource === "mapper" ? mapperLinks : tipsLinks;

  const handleSelectPatient = async (patientId: string, visitDate?: string) => {
    setSelectedPatientId(patientId);
    const patient = patients.find((p) => p.id === patientId);

    let targetDate = visitDate;
    if (!targetDate) {
      if (pendingFilter) {
        targetDate = getLocalDateISO();
      } else if (patient && patient.visits.length > 0) {
        const sorted = [...patient.visits].sort((a, b) =>
          b.date.localeCompare(a.date)
        );
        targetDate = sorted[0].date;
      } else {
        targetDate = getLocalDateISO();
      }
    }
    setSelectedVisitDate(targetDate);

    if (pendingFilter) {
      const filterToApply = pendingFilter;
      setPendingFilter(null);
      const existingVisit = patient?.visits.find((v) => v.date === targetDate);
      const mergedSymptoms = mergeVisitSymptoms(
        existingVisit?.activeSymptoms || [],
        filterToApply.symptoms
      );

      setKnowledgeSource(filterToApply.source);
      setInitialFilterConfig({
        filterMode: filterToApply.filterMode,
        entryNames: filterToApply.entrySymptomNames,
        selectedKingdom: filterToApply.selectedKingdom,
        importKey: Date.now(),
      });
      setPatientSubTab("filter");

      try {
        await upsertVisit({
          patientId,
          date: targetDate,
          activeSymptoms: mergedSymptoms,
          notes: existingVisit?.notes,
          prescriptions: existingVisit?.prescriptions,
        }).unwrap();
        toast.success(
          `Attached ${filterToApply.symptoms.length} filtered ${
            filterToApply.symptoms.length === 1 ? "symptom" : "symptoms"
          } to ${formatDisplayDate(targetDate)}`
        );
      } catch {
        toast.error("Failed to attach filtered symptoms to visit");
      }
      return;
    }

    setPatientSubTab("symptoms");
  };

  const handleOpenOrCreateVisitDate = () => {
    if (!newVisitDateInput) return;
    setSelectedVisitDate(newVisitDateInput);
    setPatientSubTab("symptoms");
  };

  const handleCreateDisease = async (name: string) => {
    if (knowledgeSource === "mapper") {
      return await addMapperDisease({ name }).unwrap();
    }
    return await addTipsDisease({ name }).unwrap();
  };

  const handleUpdateDisease = async (id: string, name: string) => {
    if (knowledgeSource === "mapper") {
      return await updateMapperDisease({ id, name }).unwrap();
    }
    return await updateTipsDisease({ id, name }).unwrap();
  };

  const handleSaveVisit = async ({
    date,
    activeSymptoms,
    notes,
  }: {
    date: string;
    activeSymptoms: VisitSymptomRef[];
    notes: string;
  }) => {
    if (!selectedPatient) return;
    try {
      await upsertVisit({
        patientId: selectedPatient.id,
        date,
        activeSymptoms,
        notes,
      }).unwrap();
      clearVisitDraft(selectedPatient.id, date);
      toast.success(`Saved visit for ${formatDisplayDate(date)}`);
    } catch {
      toast.error("Failed to save visit");
    }
  };

  const handleSaveAndGoToFilter = async (params: {
    date: string;
    activeSymptoms: VisitSymptomRef[];
    notes: string;
  }) => {
    if (!selectedPatient) return;
    try {
      await upsertVisit({
        patientId: selectedPatient.id,
        date: params.date,
        activeSymptoms: params.activeSymptoms,
        notes: params.notes,
      }).unwrap();
      clearVisitDraft(selectedPatient.id, params.date);
      setPatientSubTab("filter");
    } catch {
      toast.error("Failed to save visit");
    }
  };

  const handleUpdatePrescriptions = async (
    prescriptions: VisitPrescription[]
  ) => {
    if (!selectedPatient) return;
    const draft = readVisitDraft(selectedPatient.id, selectedVisitDate);
    await upsertVisit({
      patientId: selectedPatient.id,
      date: selectedVisitDate,
      activeSymptoms:
        draft?.activeSymptoms ??
        activeVisit?.activeSymptoms ??
        previousVisit?.activeSymptoms ??
        [],
      notes: draft?.notes ?? activeVisit?.notes,
      prescriptions,
    }).unwrap();
    clearVisitDraft(selectedPatient.id, selectedVisitDate);
  };

  const handleDeleteVisit = async (date: string) => {
    if (!selectedPatient) return;
    if (!window.confirm(`Delete visit on ${formatDisplayDate(date)}?`)) return;
    try {
      const updated = await deleteVisit({
        patientId: selectedPatient.id,
        date,
      }).unwrap();
      clearVisitDraft(selectedPatient.id, date);
      toast.success(`Deleted visit on ${formatDisplayDate(date)}`);
      const remaining = [...updated.visits].sort((a, b) =>
        b.date.localeCompare(a.date)
      );
      setSelectedVisitDate(remaining[0]?.date || getLocalDateISO());
    } catch {
      toast.error("Failed to delete visit");
    }
  };

  return (
    <div className="h-[90vh] flex flex-col bg-slate-100 text-slate-900 overflow-y-auto font-sans">
      {!selectedPatient ? (
        <PatientDirectory
          patients={patients}
          isLoading={isLoading}
          onSelectPatient={handleSelectPatient}
          pendingFilter={pendingFilter}
          onDiscardPendingFilter={() => setPendingFilter(null)}
          onImportSavedFilter={(filter) => setPendingFilter(filter)}
        />
      ) : (
        <div className="flex flex-col flex-1 min-h-0">
          {/* Selected Patient Top Bar */}
          <header className="bg-slate-900 text-white border-b border-slate-800 px-4 sm:px-6 py-3 flex flex-col lg:flex-row lg:items-center lg:justify-end gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setSelectedPatientId(null)}
                className="px-3 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 text-xs font-extrabold flex items-center gap-1.5 border border-rose-400/40 transition shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>All Patients</span>
              </button>

              <div className="px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-300 font-black text-base flex items-center gap-1 shrink-0">
                <Hash className="w-4 h-4" />
                <span>{selectedPatient.patientNumber}</span>
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                  <h1
                    title={selectedPatient.name}
                    className="text-lg font-extrabold text-emerald-400 truncate"
                  >
                    {selectedPatient.name}
                  </h1>
                </div>
                {selectedPatient.description && (
                  <p
                    title={selectedPatient.description}
                    className="text-xs text-slate-400 truncate"
                  >
                    {selectedPatient.description}
                  </p>
                )}
              </div>
            </div>

            {/* Sub-View Switcher */}
            <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800 self-start lg:self-auto shrink-0">
              <button
                type="button"
                onClick={() => setPatientSubTab("symptoms")}
                className={`px-4 py-1.5 rounded-lg text-sm font-bold flex items-center gap-2 transition ${
                  patientSubTab === "symptoms"
                    ? "bg-indigo-600 text-white shadow"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Stethoscope className="w-4 h-4" />
                <span>Visits & Symptoms</span>
              </button>
              <button
                type="button"
                onClick={() => setPatientSubTab("filter")}
                className={`px-4 py-1.5 rounded-lg text-sm font-bold flex items-center gap-2 transition ${
                  patientSubTab === "filter"
                    ? "bg-indigo-600 text-white shadow"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Filter className="w-4 h-4" />
                <span>Filter View</span>
              </button>
            </div>
          </header>

          {/* Main Workspace: Compact Visit Timeline Sidebar + Visit/Filter Content */}
          <div className="max-w-[99vw] w-full mx-auto px-3 sm:px-5 py-4 flex flex-col lg:flex-row lg:items-start gap-4 flex-1">
            {/* Visit Dates Timeline (Compact Sidebar) */}
            <aside className="w-full lg:w-[235px] xl:w-[250px] shrink-0 flex flex-col gap-3">
              {/* New Visit Creator */}
              <div className="bg-white rounded-2xl border border-slate-200 p-3 shadow-xs flex flex-col gap-2">
                <div className="text-[11px] font-black uppercase text-slate-700 flex items-center gap-1.5">
                  <CalendarPlus className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span>New / Open Visit Date</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="date"
                    value={newVisitDateInput}
                    onChange={(e) => setNewVisitDateInput(e.target.value)}
                    className="flex-1 min-w-0 px-2 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-900 focus:outline-none focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={handleOpenOrCreateVisitDate}
                    className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold transition shrink-0"
                  >
                    Open
                  </button>
                </div>
                <p className="text-[11px] leading-snug text-slate-500">
                  New dates carry forward symptoms from the latest prior visit.
                </p>
              </div>

              {/* Visit History List */}
              <div className="bg-white rounded-2xl border border-slate-200 p-3 shadow-xs flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-[11px] font-black uppercase text-slate-700 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>Visit History ({chronologicalVisits.length})</span>
                  </h2>
                </div>

                <ul className="space-y-1.5 max-h-[58vh] overflow-y-auto pr-0.5">
                  {/* Show unsaved draft entry if selectedVisitDate isn't saved yet */}
                  {!activeVisit && (
                    <li className="p-3 rounded-xl border-2 border-amber-400 bg-amber-50/70">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-black text-amber-900">
                          {formatDisplayDate(selectedVisitDate)}
                        </span>
                        <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-amber-200 text-amber-900">
                          Draft
                        </span>
                      </div>
                      <div className="text-[11px] text-amber-800 mt-1 font-semibold">
                        Unsaved new visit — save on the right
                      </div>
                    </li>
                  )}

                  {displayVisits.map((visit) => {
                    const visitNum =
                      chronologicalVisits.findIndex(
                        (v) => v.date === visit.date
                      ) + 1;
                    const isSelected = visit.date === selectedVisitDate;
                    return (
                      <li
                        key={visit.date}
                        onClick={() => setSelectedVisitDate(visit.date)}
                        className={`p-2.5 rounded-xl border cursor-pointer transition ${
                          isSelected
                            ? "border-indigo-500 bg-indigo-50/80 ring-1 ring-indigo-300"
                            : "border-slate-200 hover:border-indigo-300 hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-[10px] font-black uppercase px-1.5 py-0.5 rounded ${
                                isSelected
                                  ? "bg-indigo-600 text-white"
                                  : "bg-slate-200 text-slate-700"
                              }`}
                            >
                              #{visitNum}
                            </span>
                            <span className="text-sm font-extrabold text-slate-900">
                              {formatDisplayDate(visit.date)}
                            </span>
                          </div>
                          <span className="text-xs font-bold text-slate-600">
                            {visit.activeSymptoms.length} sym
                          </span>
                        </div>

                        {/* Diff & Rx badges */}
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          {visit.addedSymptoms.length > 0 && (
                            <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 flex items-center gap-0.5">
                              <Plus className="w-3 h-3" />
                              <span>{visit.addedSymptoms.length}</span>
                            </span>
                          )}
                          {visit.removedSymptoms.length > 0 && (
                            <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 flex items-center gap-0.5">
                              <Minus className="w-3 h-3" />
                              <span>{visit.removedSymptoms.length}</span>
                            </span>
                          )}
                          {visit.addedSymptoms.length === 0 &&
                            visit.removedSymptoms.length === 0 && (
                              <span className="text-[11px] font-semibold text-slate-400">
                                No symptom diff
                              </span>
                            )}
                          {(visit.prescriptions || []).map((rx, idx) => {
                            const kingdom = resolvePrescriptionKingdom(
                              rx,
                              mapperMeds,
                              tipsMeds
                            );
                            return (
                              <span
                                key={`${rx.medicineName}-${idx}`}
                                title={`${rx.medicineName}${rx.potency ? ` ${rx.potency}` : ""}${kingdom ? ` (${kingdom})` : ""}`}
                                className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 flex items-center gap-1 truncate max-w-full"
                              >
                                <Pill className="w-3 h-3 shrink-0" />
                                <span className="truncate">
                                  {rx.medicineName}
                                  {rx.potency ? ` ${rx.potency}` : ""}
                                </span>
                                <KingdomBadge
                                  kingdom={kingdom}
                                  size="xs"
                                  showLabel={false}
                                />
                              </span>
                            );
                          })}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </aside>

            {/* Right Main Panel (Fluid) */}
            <section className="flex-1 min-w-0 w-full">
              {patientSubTab === "symptoms" ? (
                <PatientVisitEditor
                  patientId={selectedPatient.id}
                  visitDate={selectedVisitDate}
                  visit={activeVisit}
                  previousActiveSymptoms={previousVisit?.activeSymptoms || []}
                  visitNumber={currentVisitNumber}
                  totalVisits={chronologicalVisits.length}
                  knowledgeSource={knowledgeSource}
                  onChangeKnowledgeSource={setKnowledgeSource}
                  diseases={activeDiseases}
                  links={activeLinks}
                  onCreateDisease={handleCreateDisease}
                  onUpdateDisease={handleUpdateDisease}
                  onSaveVisit={handleSaveVisit}
                  onSaveAndGoToFilter={handleSaveAndGoToFilter}
                  onUpdatePrescriptions={handleUpdatePrescriptions}
                  onDeleteVisit={handleDeleteVisit}
                  isSaving={isSavingVisit}
                  mapperMeds={mapperMeds}
                  tipsMeds={tipsMeds}
                />
              ) : (
                <PatientFilterView
                  visitDate={selectedVisitDate}
                  visit={effectiveActiveVisit}
                  knowledgeSource={knowledgeSource}
                  onChangeKnowledgeSource={setKnowledgeSource}
                  allMeds={activeMeds}
                  allDiseases={activeDiseases}
                  allLinks={activeLinks}
                  onBackToSymptoms={() => setPatientSubTab("symptoms")}
                  onUpdatePrescriptions={handleUpdatePrescriptions}
                  isSavingPrescription={isSavingVisit}
                  initialFilterConfig={initialFilterConfig}
                />
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
