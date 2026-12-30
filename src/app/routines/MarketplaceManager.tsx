"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { copyMarketplaceProfile, updateMarketplaceProfileLocalCopy } from "@/app/actions";
import { Download, UserCircle, X, Activity, CheckCircle, RefreshCw } from "lucide-react";
import AlertModal, { AlertType } from "@/components/ui/AlertModal";
import { toPlainText } from "@/lib/html";

import { PendingBars, Tabs, EmptyState } from "@/components/ui";
export default function MarketplaceManager({ initialProfiles, userRoutines }: { initialProfiles: any[], userRoutines: any[] }) {
  const [activeTab, setActiveTab] = useState<"discover" | "added">("discover");
  const router = useRouter();
  const profiles = initialProfiles;
  const [query, setQuery] = useState("");
  const [isPending, startTransition] = useTransition();
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [selectedProfile, setSelectedProfile] = useState<any | null>(null);
  const [alertConfig, setAlertConfig] = useState<{isOpen: boolean, title: string, message: string, type: AlertType, onConfirm?: () => void}>({
    isOpen: false, title: "", message: "", type: "info"
  });

  const handleDownload = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setDownloadingId(id);
    startTransition(async () => {
      const res = await copyMarketplaceProfile(id);
      if (res.success) {
        router.refresh();
        setAlertConfig({ isOpen: true, title: "Routine added", message: "You can now find this plan in Routines.", type: "success" });
      } else {
        setAlertConfig({ isOpen: true, title: "Error", message: res.error || "Failed to add profile.", type: "error" });
      }
      setDownloadingId(null);
    });
  };

  const handleUpdateLocalCopy = (marketId: string, localProfileId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    
    setAlertConfig({
      isOpen: true,
      title: "Replace your edits?",
      message: "If you proceed, any personal changes you made to the days or exercises in this routine will be permanently overwritten by the newest marketplace version.",
      type: "warning",
      onConfirm: () => {
        setDownloadingId(marketId);
        startTransition(async () => {
          const res = await updateMarketplaceProfileLocalCopy(marketId, localProfileId);
          if (res.success) {
            router.refresh();
            setAlertConfig({ isOpen: true, title: "Updated!", message: "Your local copy has been updated to the newest marketplace version.", type: "success" });
          } else {
            setAlertConfig({ isOpen: true, title: "Error", message: res.error || "Failed to update profile.", type: "error" });
          }
          setDownloadingId(null);
        });
      }
    });
  };

  const visibleProfiles = activeTab === "discover"
    ? profiles 
    : profiles.filter(p => userRoutines.some(ur => ur.sourceMarketplaceId === p.id));

  const filteredProfiles = visibleProfiles.filter(profile =>
    [profile.name, profile.ownerName].join(" ").toLowerCase().includes(query.trim().toLowerCase())
  );
  const alreadyAdded = selectedProfile && userRoutines.some(routine => routine.sourceMarketplaceId === selectedProfile.id);

  return (
    <div>
      <div className="library-tools market-tools">
        <Tabs items={[{ value: "discover", label: "Discover" }, { value: "added", label: "Added" }]} value={activeTab} onChange={setActiveTab} />
        <input type="search" value={query} onChange={e => setQuery(e.target.value)}
          aria-label="Search marketplace" placeholder="Search routine or creator" />
      </div>
      {filteredProfiles.length === 0 ? (
        <EmptyState title={query ? "No matching routines" : activeTab === "added" ? "No saved routines yet" : "No published routines yet"}
          message={query ? "Try a different exercise plan or creator." : activeTab === "added" ? "Add a plan from Discover to see it here." : "You can share a plan from your routines."} />
      ) : (
        <div className="market-grid">
        {filteredProfiles.map(p => (
          <article key={p.id} className="market-plan">
            <button type="button" className="plan-preview" onClick={() => setSelectedProfile(p)}>
              <span className="plan-art" style={{ backgroundImage: "url(/sport/" + ["squat", "barbell", "weights", "bench"][profiles.indexOf(p) % 4] + ".jpg)" }} />
              <span className="plan-author">{p.data?.routineDays?.length ?? 0} {p.data?.routineDays?.length === 1 ? "day" : "days"} · {p.ownerName}</span>
              <strong>{p.name}</strong>
            </button>
            {p.description && (
              <p className="text-sm text-fg-muted line-clamp-2">
                {p.description}
              </p>
            )}

            {(() => {
              const localMatch = userRoutines.find(ur => ur.sourceMarketplaceId === p.id);
              if (localMatch) {
                const marketTime = new Date(p.updatedAt).getTime();
                const localTime = new Date(localMatch.sourceMarketplaceUpdatedAt || 0).getTime();
                const needsUpdate = marketTime > localTime;

                if (needsUpdate) {
                  return (
                    <button 
                      onClick={(e) => handleUpdateLocalCopy(p.id, localMatch.id, e)}
                      disabled={isPending && downloadingId === p.id}
                      className="w-full flex items-center justify-center gap-2 bg-accent-fill text-on-accent p-3 font-bold text-sm transition-colors hover:bg-accent-dim disabled:opacity-50"
                    >
                      {isPending && downloadingId === p.id ? <PendingBars /> : <RefreshCw size={16} />}
                      Update Available
                    </button>
                  );
                } else {
                  return (
                    <button 
                      disabled
                      className="w-full flex items-center justify-center gap-2 bg-field text-accent dark:text-accent p-3 font-bold text-sm transition-colors opacity-80 cursor-not-allowed border border-line-strong"
                    >
                      <CheckCircle size={16} />
                      Added
                    </button>
                  );
                }
              }

              return (
                <button 
                  onClick={(e) => handleDownload(p.id, e)}
                  disabled={isPending && downloadingId === p.id}
                  className="w-full flex items-center justify-center gap-2 bg-accent-fill text-on-accent p-3 font-bold text-sm transition-colors hover:bg-accent-dim disabled:opacity-50"
                >
                  {isPending && downloadingId === p.id ? <PendingBars /> : <Download size={16} />}
                  Add to Routines
                </button>
              );
            })()}
          </article>
        ))}
        </div>
      )}

      {/* DETAIL MODAL */}
      {selectedProfile && (
        <div className="fixed inset-0 bg-background z-[100] overflow-y-auto animate-rise duration-300">
          <div className="p-4 md:p-8 max-w-2xl mx-auto pb-24">
            <header className="flex justify-between items-center mb-6">
              <h2 className="text-2xl font-bold text-accent uppercase tracking-tight">Routine details</h2>
              <button aria-label="Close routine" onClick={() => setSelectedProfile(null)} className="p-2 bg-field text-fg-muted rounded-full">
                <X size={24} />
              </button>
            </header>

            <div className="bg-panel border border-line p-6 space-y-6">
              <div className="flex items-center gap-4">
                {selectedProfile.ownerPicUrl ? (
                  <img src={`/api/blob?url=${encodeURIComponent(selectedProfile.ownerPicUrl)}`} alt="Owner" onError={e => { e.currentTarget.hidden = true; }} className="w-16 h-16 rounded-full object-cover bg-black border border-line" />
                ) : (
                  <div className="w-16 h-16 rounded-full bg-field flex items-center justify-center border border-line">
                    <UserCircle size={32} className="text-fg-muted" />
                  </div>
                )}
                <div>
                  <h1 className="text-2xl font-bold text-fg uppercase">{selectedProfile.name}</h1>
                  <p className="text-sm font-semibold text-fg-muted">Created by {selectedProfile.ownerName}</p>
                </div>
              </div>

              {selectedProfile.description && (
                <p className="text-sm text-fg bg-field p-4 leading-relaxed">
                  {selectedProfile.description}
                </p>
              )}

              <div className="pt-4 border-t border-line">
                <h3 className="font-bold text-lg mb-4 text-accent">Included Days</h3>
                <div className="space-y-4">
                  {selectedProfile.data.routineDays?.slice().sort((a: any, b: any) => a.dayNumber - b.dayNumber).map((day: any) => (
                    <div key={day.id} className="bg-background border border-line p-4">
                      <div className="flex justify-between items-center mb-2">
                        <h4 className="font-bold text-fg">Day {day.dayNumber}: {day.dayName}</h4>
                        {day.isRestDay && <span className="bg-field text-accent text-xs px-2 py-1 font-bold">Rest Day</span>}
                      </div>
                      {day.description && (
                        // Preview only — flatten another author's rich text rather than rendering their markup.
                        <p className="text-xs text-fg-muted mb-3 line-clamp-3">{toPlainText(day.description)}</p>
                      )}
                      
                      {!day.isRestDay && day.exercises && day.exercises.length > 0 && (
                        <div className="space-y-2 mt-3">
                          {day.exercises.map((ex: any) => (
                            <div key={ex.id} className="flex items-center justify-between bg-field p-2 text-sm">
                              <div className="flex items-center gap-2">
                                <Activity size={16} className="text-accent" />
                                <span className="font-semibold">{ex.name}</span>
                              </div>
                              <span className="text-xs text-fg-muted">{ex.sets}x{ex.reps}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="fixed bottom-0 left-0 right-0 p-4 bg-background border-t border-line pb-safe">
              <div className="max-w-2xl mx-auto flex gap-4">
                <button 
                  onClick={() => handleDownload(selectedProfile.id)}
                  disabled={alreadyAdded || isPending}
                  className="flex-1 bg-accent-fill text-on-accent py-4 font-bold text-lg flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {alreadyAdded ? "In your routines" : isPending && downloadingId === selectedProfile.id ? (
                    <><PendingBars className="h-4 w-8" /> Adding to Routines...</>
                  ) : (
                    <><Download size={24} /> Add to My Routines</>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <AlertModal 
        isOpen={alertConfig.isOpen}
        onClose={() => setAlertConfig(prev => ({ ...prev, isOpen: false, onConfirm: undefined }))}
        onConfirm={alertConfig.onConfirm}
        title={alertConfig.title}
        message={alertConfig.message}
        type={alertConfig.type}
      />
    </div>
  );
}
