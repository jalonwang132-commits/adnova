import { Check, ClipboardCheck, Clock3, Eye, Pencil, ShieldCheck, XCircle } from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { LoadingState } from "../components/LoadingState";
import { MetricCard } from "../components/MetricCard";
import { PageHeader } from "../components/PageHeader";
import { RiskBadge } from "../components/RiskBadge";
import { SectionCard } from "../components/SectionCard";
import { StatusBadge } from "../components/StatusBadge";
import { actionTypeLabel, money, percent, riskStatusLabel } from "../lib/format";
import type { ActionRecord, ActionType, MaterialSummary } from "../types";

type PlanMode = "confirm" | "edit";

const actionOptions: Array<{ value: ActionType; label: string }> = [
  { value: "lower_budget", label: "降低预算" },
  { value: "pause_material", label: "暂停素材" },
  { value: "replace_material", label: "替换素材" },
  { value: "start_ab_test", label: "发起 A/B 测试" },
  { value: "check_landing_page", label: "检查落地页" },
  { value: "check_tracking", label: "检查转化回传" },
  { value: "adjust_audience", label: "调整人群" },
  { value: "observe", label: "继续观察" }
];

const adjustmentOptions = ["", "10%", "20%", "30%", "50%", "24h", "48h", "72h"];
const dismissReasons = [
  "数据样本不足，继续观察",
  "当前业务活动期，不适合调整",
  "已在线下处理",
  "需要和投放负责人确认",
  "判断为短期波动",
  "AI 判断不符合实际业务情况",
  "其他"
];

export function ActionsPage() {
  const [actions, setActions] = useState<ActionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [planModal, setPlanModal] = useState<{ mode: PlanMode; action: ActionRecord } | null>(null);
  const [observeModal, setObserveModal] = useState<ActionRecord | null>(null);
  const [dismissModal, setDismissModal] = useState<ActionRecord | null>(null);
  const [detailModal, setDetailModal] = useState<ActionRecord | null>(null);
  const [materialMap, setMaterialMap] = useState<Record<string, MaterialSummary>>({});
  const [formActionType, setFormActionType] = useState<ActionType>("observe");
  const [adjustmentValue, setAdjustmentValue] = useState("");
  const [observeHours, setObserveHours] = useState(24);
  const [decisionNote, setDecisionNote] = useState("");
  const [dismissReason, setDismissReason] = useState(dismissReasons[0]);
  const [customDismissReason, setCustomDismissReason] = useState("");

  const load = () => api.actions().then((items) => setActions(sortActions(items)));

  useEffect(() => {
    load().finally(() => setLoading(false));
  }, []);

  const fetchMaterial = async (action: ActionRecord) => {
    if (materialMap[action.material_id]) return;
    try {
      const material = await api.material(action.material_id);
      setMaterialMap((prev) => ({ ...prev, [action.material_id]: material }));
    } catch {
      // The action record itself is still enough for confirmation.
    }
  };

  const openPlan = async (action: ActionRecord, mode: PlanMode) => {
    await fetchMaterial(action);
    setFormActionType((action.final_action_type ?? action.action_type ?? action.original_action_type ?? "observe") as ActionType);
    setAdjustmentValue(action.adjustment_value ?? defaultAdjustment(action));
    setObserveHours(action.observe_hours ?? 24);
    setDecisionNote(action.decision_note || defaultDecisionNote(action));
    setPlanModal({ action, mode });
  };

  const openObserve = async (action: ActionRecord) => {
    await fetchMaterial(action);
    setObserveHours(action.observe_hours ?? 24);
    setDecisionNote(action.decision_note || "继续观察 24 小时，复查 CTR、CVR、CPA 和转化量变化。");
    setObserveModal(action);
  };

  const openDismiss = async (action: ActionRecord) => {
    await fetchMaterial(action);
    setDismissReason(dismissReasons[0]);
    setCustomDismissReason("");
    setDismissModal(action);
  };

  const savePlan = async () => {
    if (!planModal || !decisionNote.trim()) {
      setMessage("请填写优化师备注后再保存。");
      return;
    }
    if (planModal.mode === "edit") {
      await api.updateActionPlan({
        action_id: planModal.action.action_id,
        final_action_type: formActionType,
        adjustment_value: adjustmentValue,
        observe_hours: observeHours,
        decision_note: decisionNote,
        operator: "优化师"
      });
      setMessage("已调整执行方案，状态变为“已调整待执行”。");
    } else {
      await api.confirmAction({
        action_id: planModal.action.action_id,
        final_action_type: formActionType,
        adjustment_value: adjustmentValue,
        observe_hours: observeHours,
        decision_note: decisionNote,
        operator: "优化师"
      });
      setMessage("系统已记录优化师确认的执行方案。当前 Demo 不会真实修改广告预算、出价或素材状态。");
    }
    setPlanModal(null);
    await load();
  };

  const saveObserve = async () => {
    if (!observeModal || !decisionNote.trim()) {
      setMessage("请填写观察备注。");
      return;
    }
    await api.observeAction({
      action_id: observeModal.action_id,
      observe_hours: observeHours,
      decision_note: decisionNote,
      operator: "优化师"
    });
    setMessage(`已标记为继续观察，建议在 ${observeHours} 小时后复查 CTR、CVR、CPA 和转化量变化。`);
    setObserveModal(null);
    await load();
  };

  const saveDismiss = async () => {
    if (!dismissModal) return;
    const reason = dismissReason === "其他" ? customDismissReason.trim() : dismissReason;
    if (!reason) {
      setMessage("请选择或填写暂不执行原因。");
      return;
    }
    await api.dismissAction({ action_id: dismissModal.action_id, dismiss_reason: reason, operator: "优化师" });
    setMessage("已记录暂不执行原因，该动作不再作为待确认动作处理。");
    setDismissModal(null);
    await load();
  };

  if (loading) return <LoadingState label="正在加载动作队列" />;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Human Confirmation"
        title="动作确认"
        description="所有预算、暂停、替换类动作进入确认队列。系统仅记录优化师确认，不会真实操作广告平台。"
        icon={ClipboardCheck}
        actions={<Link to="/alerts" className="btn-secondary">返回预警中心</Link>}
      />

      <div className="grid gap-4 md:grid-cols-3">
        <MetricCard label="动作总数" value={actions.length} hint="本地 actions.json 记录" icon={ClipboardCheck} tone="brand" />
        <MetricCard label="待处理" value={actions.filter((item) => ["pending_confirmation", "edited_pending", "observing"].includes(item.status)).length} hint="需要优化师处理" icon={Clock3} tone="warning" />
        <MetricCard label="已确认/暂不执行" value={actions.filter((item) => ["executed_in_demo", "dismissed"].includes(item.status)).length} hint="保留记录用于复盘" icon={ShieldCheck} tone="good" />
      </div>

      <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-900">
        该动作会影响客户投放决策。当前 Demo 仅记录优化师确认的执行方案，不会真实修改广告预算、出价、素材状态或广告计划。
      </p>
      {message && <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}

      {actions.length === 0 ? (
        <section className="surface-card p-8 text-center">
          <ShieldCheck className="mx-auto text-brand" size={32} aria-hidden="true" />
          <p className="mt-3 text-base font-semibold text-ink">暂无待处理动作</p>
          <p className="mt-1 text-sm text-slate-500">可从预警中心或素材详情创建治理动作。</p>
          <Link to="/alerts" className="mt-4 inline-flex h-10 items-center justify-center rounded-lg bg-brand px-4 text-sm font-semibold text-white focus-ring">
            前往预警中心
          </Link>
        </section>
      ) : (
        <SectionCard title="动作确认队列" description="确认前可调整方案、继续观察或暂不执行；所有决策都会保留在动作记录中。" icon={ClipboardCheck} bodyClassName="p-0">
          <div className="overflow-x-auto">
            <table className="min-w-[1280px] divide-y divide-line text-sm">
              <thead className="table-head">
                <tr>
                  <th className="px-4 py-3">动作名称</th>
                  <th className="px-4 py-3">素材</th>
                  <th className="px-4 py-3">AI 原始建议</th>
                  <th className="px-4 py-3">当前执行方案</th>
                  <th className="px-4 py-3">状态</th>
                  <th className="px-4 py-3">原因</th>
                  <th className="px-4 py-3 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {actions.map((action) => (
                  <tr key={action.action_id} className="table-row align-top">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-ink">{displayFinalLabel(action)}</p>
                      <p className="mt-1 text-xs text-slate-500">{action.action_id}</p>
                    </td>
                    <td className="px-4 py-3">
                      <Link to={`/materials/${action.material_id}`} className="font-semibold text-brand">
                        {action.material_name || action.material_id}
                      </Link>
                      <p className="mt-1 text-xs text-slate-500">{action.material_id}</p>
                      {action.risk_status && <div className="mt-2"><RiskBadge status={action.risk_status} /></div>}
                    </td>
                    <td className="max-w-xs px-4 py-3">
                      <p className="font-semibold text-ink">{displayOriginalLabel(action)}</p>
                      <p className="mt-1 text-xs leading-5 text-slate-500">{action.original_suggestion || action.reason}</p>
                    </td>
                    <td className="max-w-xs px-4 py-3">
                      <p className="font-semibold text-ink">{displayFinalLabel(action)}</p>
                      <p className="mt-1 text-xs text-slate-500">参数：{action.adjustment_value || "-"} · 观察 {action.observe_hours ?? 24}h</p>
                      {action.decision_note && <p className="mt-1 text-xs leading-5 text-slate-600">{action.decision_note}</p>}
                      {action.dismiss_reason && <p className="mt-1 text-xs leading-5 text-rose-700">暂不执行原因：{action.dismiss_reason}</p>}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={action.status} label={statusLabel(action)} />
                    </td>
                    <td className="max-w-sm px-4 py-3 leading-6 text-slate-600">{action.reason}</td>
                    <td className="px-4 py-3 text-right">
                      <ActionButtons
                        action={action}
                        onEdit={() => openPlan(action, "edit")}
                        onConfirm={() => openPlan(action, "confirm")}
                        onObserve={() => openObserve(action)}
                        onDismiss={() => openDismiss(action)}
                        onDetail={() => setDetailModal(action)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}

      {planModal && (
        <PlanModal
          title={planModal.mode === "confirm" ? "确认执行建议动作" : "调整执行方案"}
          action={planModal.action}
          material={materialMap[planModal.action.material_id]}
          actionType={formActionType}
          adjustmentValue={adjustmentValue}
          observeHours={observeHours}
          decisionNote={decisionNote}
          confirmLabel={planModal.mode === "confirm" ? "确认执行" : "保存调整"}
          onActionTypeChange={setFormActionType}
          onAdjustmentChange={setAdjustmentValue}
          onObserveHoursChange={setObserveHours}
          onDecisionNoteChange={setDecisionNote}
          onClose={() => setPlanModal(null)}
          onConfirm={savePlan}
        />
      )}

      {observeModal && (
        <ObserveModal
          action={observeModal}
          material={materialMap[observeModal.material_id]}
          observeHours={observeHours}
          decisionNote={decisionNote}
          onObserveHoursChange={setObserveHours}
          onDecisionNoteChange={setDecisionNote}
          onClose={() => setObserveModal(null)}
          onConfirm={saveObserve}
        />
      )}

      {dismissModal && (
        <DismissModal
          action={dismissModal}
          material={materialMap[dismissModal.material_id]}
          dismissReason={dismissReason}
          customDismissReason={customDismissReason}
          onDismissReasonChange={setDismissReason}
          onCustomDismissReasonChange={setCustomDismissReason}
          onClose={() => setDismissModal(null)}
          onConfirm={saveDismiss}
        />
      )}

      {detailModal && (
        <DetailModal action={detailModal} material={materialMap[detailModal.material_id]} onClose={() => setDetailModal(null)} />
      )}
    </div>
  );
}

function sortActions(actions: ActionRecord[]) {
  const rank: Record<string, number> = {
    pending_confirmation: 0,
    edited_pending: 1,
    observing: 2,
    executed_in_demo: 3,
    dismissed: 4,
    confirmed: 5,
    rejected: 6
  };
  return [...actions].sort((a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9) || (b.created_at || "").localeCompare(a.created_at || ""));
}

function displayOriginalLabel(action: ActionRecord) {
  return action.original_action_label || action.proposed_change || actionTypeLabel[action.original_action_type ?? action.action_type ?? "observe"];
}

function displayFinalLabel(action: ActionRecord) {
  return action.final_action_label || action.proposed_change || actionTypeLabel[action.final_action_type ?? action.action_type ?? "observe"];
}

function statusLabel(action: ActionRecord) {
  const map: Record<ActionRecord["status"], string> = {
    pending_confirmation: "待确认执行",
    edited_pending: "已调整待执行",
    executed_in_demo: "已确认执行",
    observing: "继续观察",
    dismissed: "暂不执行",
    confirmed: "已确认",
    rejected: "已驳回"
  };
  return map[action.status] ?? action.status;
}

function defaultAdjustment(action: ActionRecord) {
  if (action.adjustment_value) return action.adjustment_value;
  const type = action.final_action_type ?? action.action_type ?? action.original_action_type;
  if (type === "lower_budget") return "30%";
  if (type === "start_ab_test") return "20%";
  if (type === "observe") return "24h";
  return "";
}

function defaultDecisionNote(action: ActionRecord) {
  if (action.decision_note) return action.decision_note;
  const type = action.final_action_type ?? action.action_type ?? action.original_action_type;
  if (type === "lower_budget") return "先降低预算 30%，观察 24 小时。如果仍连续 0 转化，再考虑暂停素材。";
  if (type === "observe") return "继续观察 24 小时，复查 CTR、CVR、CPA 和转化量变化。";
  return "确认记录该处理方案，当前 Demo 不会真实修改广告平台。";
}

function ActionButtons({
  action,
  onEdit,
  onConfirm,
  onObserve,
  onDismiss,
  onDetail
}: {
  action: ActionRecord;
  onEdit: () => void;
  onConfirm: () => void;
  onObserve: () => void;
  onDismiss: () => void;
  onDetail: () => void;
}) {
  if (action.status === "executed_in_demo") {
    return <button onClick={onDetail} className="btn-secondary"><Eye size={15} />查看执行方案</button>;
  }
  if (action.status === "dismissed") {
    return <button onClick={onDetail} className="btn-secondary"><Eye size={15} />查看暂不执行原因</button>;
  }
  return (
    <div className="flex min-w-44 flex-col items-end gap-2">
      <button onClick={onConfirm} className="btn-primary"><Check size={15} />确认执行</button>
      <div className="flex flex-wrap justify-end gap-2">
        <button onClick={onEdit} className="btn-secondary"><Pencil size={15} />{action.status === "edited_pending" ? "再次调整" : "调整方案"}</button>
        <button onClick={onObserve} className="btn-secondary"><Clock3 size={15} />继续观察</button>
        <button onClick={onDismiss} className="btn-secondary"><XCircle size={15} />暂不执行</button>
      </div>
    </div>
  );
}

function PlanModal(props: {
  title: string;
  action: ActionRecord;
  material?: MaterialSummary;
  actionType: ActionType;
  adjustmentValue: string;
  observeHours: number;
  decisionNote: string;
  confirmLabel: string;
  onActionTypeChange: (value: ActionType) => void;
  onAdjustmentChange: (value: string) => void;
  onObserveHoursChange: (value: number) => void;
  onDecisionNoteChange: (value: string) => void;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <ModalShell title={props.title} onClose={props.onClose}>
      <ActionContext action={props.action} material={props.material} />
      <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-900">
        该动作会影响客户投放决策。当前 Demo 仅记录优化师确认的执行方案，不会真实修改广告预算、出价、素材状态或广告计划。
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="执行动作">
          <select className="input" value={props.actionType} onChange={(event) => props.onActionTypeChange(event.target.value as ActionType)}>
            {actionOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </Field>
        <Field label="执行参数">
          <select className="input" value={props.adjustmentValue} onChange={(event) => props.onAdjustmentChange(event.target.value)}>
            {adjustmentOptions.map((option) => <option key={option || "empty"} value={option}>{option || "无固定参数"}</option>)}
          </select>
        </Field>
        <Field label="观察时长">
          <input className="input" type="number" min={1} max={168} value={props.observeHours} onChange={(event) => props.onObserveHoursChange(Number(event.target.value))} />
        </Field>
        <Field label="优化师备注">
          <textarea className="input min-h-24 py-2" value={props.decisionNote} onChange={(event) => props.onDecisionNoteChange(event.target.value)} />
        </Field>
      </div>
      <ModalActions onClose={props.onClose} onConfirm={props.onConfirm} confirmLabel={props.confirmLabel} />
    </ModalShell>
  );
}

function ObserveModal(props: {
  action: ActionRecord;
  material?: MaterialSummary;
  observeHours: number;
  decisionNote: string;
  onObserveHoursChange: (value: number) => void;
  onDecisionNoteChange: (value: string) => void;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <ModalShell title="继续观察该素材" onClose={props.onClose}>
      <ActionContext action={props.action} material={props.material} />
      <p className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm leading-6 text-sky-900">
        系统将该动作标记为继续观察，并保留素材风险状态。建议在观察期结束后重新查看 CTR、CVR、CPA 和转化量变化。
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="观察时长">
          <input className="input" type="number" min={1} max={168} value={props.observeHours} onChange={(event) => props.onObserveHoursChange(Number(event.target.value))} />
        </Field>
        <Field label="观察备注">
          <textarea className="input min-h-24 py-2" value={props.decisionNote} onChange={(event) => props.onDecisionNoteChange(event.target.value)} />
        </Field>
      </div>
      <ModalActions onClose={props.onClose} onConfirm={props.onConfirm} confirmLabel="确认继续观察" />
    </ModalShell>
  );
}

function DismissModal(props: {
  action: ActionRecord;
  material?: MaterialSummary;
  dismissReason: string;
  customDismissReason: string;
  onDismissReasonChange: (value: string) => void;
  onCustomDismissReasonChange: (value: string) => void;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <ModalShell title="确认暂不执行该建议？" onClose={props.onClose}>
      <ActionContext action={props.action} material={props.material} />
      <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-900">
        该建议来自系统对素材风险的识别。当前素材可能存在预算浪费、转化异常或持续衰退风险。如果你认为该建议不适合当前业务情况，可以选择暂不执行。系统会记录原因，用于后续复盘，不会再把该动作保留在待确认队列中。
      </p>
      <Field label="暂不执行原因">
        <select className="input" value={props.dismissReason} onChange={(event) => props.onDismissReasonChange(event.target.value)}>
          {dismissReasons.map((reason) => <option key={reason} value={reason}>{reason}</option>)}
        </select>
      </Field>
      {props.dismissReason === "其他" && (
        <Field label="其他原因">
          <textarea className="input min-h-24 py-2" value={props.customDismissReason} onChange={(event) => props.onCustomDismissReasonChange(event.target.value)} />
        </Field>
      )}
      <ModalActions onClose={props.onClose} onConfirm={props.onConfirm} confirmLabel="确认暂不执行" closeLabel="返回处理" />
    </ModalShell>
  );
}

function DetailModal({ action, material, onClose }: { action: ActionRecord; material?: MaterialSummary; onClose: () => void }) {
  return (
    <ModalShell title="查看执行方案" onClose={onClose}>
      <ActionContext action={action} material={material} />
      <div className="grid gap-3 md:grid-cols-2">
        <Info label="最终动作" value={displayFinalLabel(action)} />
        <Info label="执行参数" value={action.adjustment_value || "-"} />
        <Info label="观察时长" value={`${action.observe_hours ?? 24} 小时`} />
        <Info label="操作人" value={action.operator || "-"} />
        <Info label="确认时间" value={action.confirmed_at ? new Date(action.confirmed_at).toLocaleString("zh-CN") : "-"} />
        <Info label="暂不执行原因" value={action.dismiss_reason || "-"} />
      </div>
      {action.decision_note && <p className="rounded-lg bg-field p-3 text-sm leading-6 text-slate-700">{action.decision_note}</p>}
      <ModalActions onClose={onClose} closeLabel="关闭" />
    </ModalShell>
  );
}

function ActionContext({ action, material }: { action: ActionRecord; material?: MaterialSummary }) {
  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-2">
        <Info label="素材名称" value={action.material_name || material?.material_name || action.material_id} />
        <Info label="风险状态" value={action.risk_status ? riskStatusLabel[action.risk_status] : material?.risk_status ? riskStatusLabel[material.risk_status] : "-"} />
        <Info label="AI 建议动作" value={displayOriginalLabel(action)} />
        <Info label="AI 建议原因" value={action.original_suggestion || action.reason} />
      </div>
      <div className="grid gap-3 md:grid-cols-4">
        <Info label="近 7 日消耗" value={material ? money(material.total_cost_7d) : "-"} />
        <Info label="CTR 变化" value={material ? percent(material.change_rates.ctr_change) : "-"} />
        <Info label="CVR 变化" value={material ? percent(material.change_rates.cvr_change) : "-"} />
        <Info label="CPA 变化" value={material ? percent(material.change_rates.cpa_change) : "-"} />
      </div>
    </div>
  );
}

function ModalShell({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/30 px-4 py-8 backdrop-blur-sm">
      <section className="w-full max-w-3xl rounded-2xl border border-line bg-white shadow-panel">
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <h2 className="text-lg font-semibold text-ink">{title}</h2>
          <button onClick={onClose} className="rounded-lg px-2 py-1 text-sm font-semibold text-slate-500 hover:bg-field focus-ring">关闭</button>
        </div>
        <div className="space-y-4 p-5">{children}</div>
      </section>
    </div>
  );
}

function ModalActions({ onClose, onConfirm, confirmLabel, closeLabel = "取消" }: { onClose: () => void; onConfirm?: () => void; confirmLabel?: string; closeLabel?: string }) {
  return (
    <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
      <button onClick={onClose} className="btn-secondary">{closeLabel}</button>
      {onConfirm && <button onClick={onConfirm} className="btn-primary">{confirmLabel}</button>}
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-semibold text-slate-700">{label}</span>
      {children}
    </label>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-field p-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-1 text-sm font-semibold text-ink">{value}</p>
    </div>
  );
}
