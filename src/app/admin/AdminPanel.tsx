"use client";

import { useState, useTransition } from "react";
import { adminToggleUserStatus, adminDeleteUser, adminDeleteMarketplaceItem } from "@/app/actions";
import { coachTree, type AccountNode } from "@/lib/coachTree";
import s from "./tree.module.css";
import {
  CornerDownRight,
  ChevronDown,
  ChevronRight,
  Shield,
  Trash2,
  ToggleLeft,
  ToggleRight,
  CheckCircle,
  XCircle,
} from "lucide-react";
import AlertModal, { AlertType } from "@/components/ui/AlertModal";
import { Tabs, Chip, PageTitle, RouteLoader, StatBlock, StatRow } from "@/components/ui";

export default function AdminPanel({
  initialUsers,
  initialMarketplace,
}: {
  initialUsers: (AccountNode & { isActive: boolean; gender: string | null; height: number })[];
  initialMarketplace: {
    id: string;
    name: string;
    ownerName: string;
    ownerEmail: string;
    description: string;
    createdAt: Date;
  }[];
}) {
  const [users, setUsers] = useState(initialUsers);
  const [collapsed, setCollapsed] = useState(new Set<string>());
  const rows = coachTree(users, collapsed);
  const [marketplace, setMarketplace] = useState(initialMarketplace);
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<"users" | "marketplace">("users");
  const [alertConfig, setAlertConfig] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    type: AlertType;
    onConfirm?: () => void;
  }>({
    isOpen: false,
    title: "",
    message: "",
    type: "info",
  });

  const handleToggle = (userId: string, email: string, currentStatus: boolean) => {
    setAlertConfig({
      isOpen: true,
      title: currentStatus ? "Deactivate User?" : "Activate User?",
      message: `Are you sure you want to ${currentStatus ? "deactivate" : "activate"} ${email}?`,
      type: "warning",
      onConfirm: () => {
        startTransition(async () => {
          const res = await adminToggleUserStatus(userId);
          if (res.success) {
            setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, isActive: !!res.newStatus } : u)));
          }
        });
      },
    });
  };

  const handleDeleteUser = (userId: string, email: string) => {
    setAlertConfig({
      isOpen: true,
      title: "Delete User?",
      message: `Permanently delete ${email} and ALL their data? This cannot be undone.`,
      type: "error",
      onConfirm: () => {
        startTransition(async () => {
          const res = await adminDeleteUser(userId);
          if (res.success) {
            setUsers((prev) => prev.filter((u) => u.id !== userId));
          }
        });
      },
    });
  };

  const handleDeleteMarketplace = (itemId: string, name: string) => {
    setAlertConfig({
      isOpen: true,
      title: "Delete Marketplace Item?",
      message: `Remove "${name}" from the marketplace permanently?`,
      type: "warning",
      onConfirm: () => {
        startTransition(async () => {
          const res = await adminDeleteMarketplaceItem(itemId);
          if (res.success) {
            setMarketplace((prev) => prev.filter((m) => m.id !== itemId));
          }
        });
      },
    });
  };

  return (
    <div className="space-y-6 pb-20 animate-rise">
      {isPending && (
        <div className="fixed inset-0 bg-background/50 backdrop-blur-sm z-[100] flex items-center justify-center">
          <RouteLoader compact label="Admin data" />
        </div>
      )}

      {/* Header */}
      <PageTitle
        title="Administration"
        eyebrow="Restricted access"
        right={
          <Chip variant="danger" icon={<Shield size={11} />}>
            Admin
          </Chip>
        }
      />

      {/* Stats */}
      <div className="border border-line">
        <StatRow>
          <StatBlock label="Users" value={users.length} />
          <StatBlock label="Market items" value={marketplace.length} />
          <StatBlock
            label="Coaches"
            value={new Set(users.flatMap((u) => (u.coachLink ? [u.coachLink.coachId] : []))).size}
          />
        </StatRow>
      </div>

      <Tabs
        items={[
          { value: "users", label: "Users" },
          { value: "marketplace", label: "Marketplace" },
        ]}
        value={activeTab}
        onChange={setActiveTab}
      />

      {activeTab === "users" && (
        <div className={s.tree}>
          {rows.map(({ user, parent, depth, count, circular }) => (
            <div
              key={user.id}
              className={s.item}
              style={{
                marginInlineStart: "min(" + Math.min(5, depth) * 26 + "px," + Math.min(5, depth) * 3 + "vw)",
              }}
            >
              {depth > 0 && <CornerDownRight size={16} className={s.branch} />}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  {parent && (
                    <p className={s.parent}>
                      Coach · <b>{parent.name || parent.email}</b>
                      {circular ? " · Circular link" : ""}
                    </p>
                  )}
                  <p className="font-bold text-base text-fg">{user.name || "No name"}</p>
                  {count > 0 && (
                    <button
                      className={s.toggle}
                      aria-expanded={!collapsed.has(user.id)}
                      onClick={() =>
                        setCollapsed((prev) => {
                          const next = new Set(prev);
                          if (next.has(user.id)) next.delete(user.id);
                          else next.add(user.id);
                          return next;
                        })
                      }
                    >
                      {collapsed.has(user.id) ? <ChevronRight size={16} /> : <ChevronDown size={16} />}{" "}
                      {count} {count === 1 ? "trainee" : "trainees"}
                    </button>
                  )}
                  <p className="text-xs text-fg-muted">{user.email}</p>
                  <div className="flex flex-wrap items-center gap-2 mt-1.5">
                    {user.isActive ? (
                      <span className="flex items-center gap-1 text-xs font-bold text-accent bg-field px-2 py-0.5 rounded-full">
                        <CheckCircle size={11} /> Active
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-xs font-bold text-danger bg-danger-fill/20 px-2 py-0.5 rounded-full">
                        <XCircle size={11} /> Inactive
                      </span>
                    )}
                    {user.gender && <span className="text-xs text-fg-muted capitalize">{user.gender}</span>}
                    {user.height && <span className="text-xs text-fg-muted">{user.height}cm</span>}
                  </div>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button
                    onClick={() => handleToggle(user.id, user.email, user.isActive)}
                    className={`p-2 border transition-colors ${
                      user.isActive
                        ? "bg-danger-fill/20 text-danger border-danger/30 hover:bg-danger-fill/30"
                        : "bg-field text-accent border-line hover:bg-field"
                    }`}
                    title={user.isActive ? "Deactivate" : "Activate"}
                  >
                    {user.isActive ? <ToggleRight size={18} /> : <ToggleLeft size={18} />}
                  </button>
                  <button
                    onClick={() => handleDeleteUser(user.id, user.email)}
                    className="p-2 border bg-danger-fill/20 text-danger border-danger/30 hover:bg-danger-fill/30 transition-colors"
                    title="Delete User"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              </div>
            </div>
          ))}
          {users.length === 0 && <p className="text-center text-fg-muted py-10 text-sm">No users found.</p>}
        </div>
      )}

      {/* Marketplace Tab */}
      {activeTab === "marketplace" && (
        <div className="admin-list">
          {marketplace.map((item) => (
            <div
              key={item.id}
              className="bg-panel border border-line p-4 flex items-start justify-between gap-3"
            >
              <div className="min-w-0 flex-1">
                <p className="font-bold text-sm text-fg truncate">{item.name}</p>
                <p className="text-xs text-fg-muted truncate">
                  by {item.ownerName} ({item.ownerEmail})
                </p>
                {item.description && (
                  <p className="text-xs text-fg-dim mt-1 line-clamp-2">{item.description}</p>
                )}
                <p className="text-xs text-fg-dim mt-1">{new Date(item.createdAt).toLocaleDateString()}</p>
              </div>
              <button
                onClick={() => handleDeleteMarketplace(item.id, item.name)}
                className="shrink-0 p-2 border bg-danger-fill/20 text-danger border-danger/30 hover:bg-danger-fill/30 transition-colors"
                title="Delete"
              >
                <Trash2 size={18} />
              </button>
            </div>
          ))}
          {marketplace.length === 0 && (
            <p className="text-center text-fg-muted py-10 text-sm">No marketplace items found.</p>
          )}
        </div>
      )}

      <AlertModal
        isOpen={alertConfig.isOpen}
        onClose={() => setAlertConfig((prev) => ({ ...prev, isOpen: false, onConfirm: undefined }))}
        onConfirm={alertConfig.onConfirm}
        title={alertConfig.title}
        message={alertConfig.message}
        type={alertConfig.type}
        confirmText={alertConfig.type === "error" ? "Delete" : "Confirm"}
        cancelText="Cancel"
      />
    </div>
  );
}
