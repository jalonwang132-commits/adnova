import { Bot, Mail, Save, Send, Settings, ShieldCheck, Webhook, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api/client";
import { LoadingState } from "../components/LoadingState";
import { PageHeader } from "../components/PageHeader";
import { SectionCard } from "../components/SectionCard";
import { StatusBadge } from "../components/StatusBadge";
import { settingStatusLabel } from "../lib/format";
import type {
  AISettingsUpdate,
  NotificationPolicy,
  NotificationSettingsUpdate,
  TestResult
} from "../types";

const defaultAi: AISettingsUpdate = {
  base_url: "",
  api_key: "",
  model: "",
  timeout: 30
};

const defaultNotifications: NotificationSettingsUpdate = {
  smtp: {
    host: "",
    port: 587,
    user: "",
    password: "",
    from_email: "",
    use_tls: true,
    email_to: ""
  },
  webhook: {
    url: "",
    header_key: "",
    header_value: "",
    secret: ""
  }
};

const defaultPolicy: NotificationPolicy = {
  popup_severe_decay: true,
  popup_waste_risk: true,
  popup_suspected_decay: false,
  email_severe_decay: false,
  email_waste_risk: false,
  webhook_severe_decay: false,
  webhook_waste_risk: false,
  require_confirmation_before_external: true
};

export function SettingsPage() {
  const { tab } = useParams();
  const active = tab ?? "ai";
  const [loading, setLoading] = useState(true);
  const [ai, setAi] = useState<AISettingsUpdate>(defaultAi);
  const [aiMasked, setAiMasked] = useState("");
  const [aiStatus, setAiStatus] = useState("unconfigured");
  const [aiError, setAiError] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<NotificationSettingsUpdate>(defaultNotifications);
  const [smtpMasked, setSmtpMasked] = useState("");
  const [webhookHeaderMasked, setWebhookHeaderMasked] = useState("");
  const [webhookSecretMasked, setWebhookSecretMasked] = useState("");
  const [smtpStatus, setSmtpStatus] = useState("unconfigured");
  const [webhookStatus, setWebhookStatus] = useState("unconfigured");
  const [channelError, setChannelError] = useState<string | null>(null);
  const [policy, setPolicy] = useState<NotificationPolicy>(defaultPolicy);
  const [message, setMessage] = useState("");

  useEffect(() => {
    Promise.all([api.aiSettings(), api.notificationSettings(), api.notificationPolicy()])
      .then(([aiSettings, notificationSettings, notificationPolicy]) => {
        setAi({
          base_url: aiSettings.base_url,
          api_key: "",
          model: aiSettings.model,
          timeout: aiSettings.timeout
        });
        setAiMasked(aiSettings.api_key_masked);
        setAiStatus(aiSettings.status);
        setAiError(aiSettings.last_test_error ?? null);
        setNotifications({
          smtp: {
            host: notificationSettings.smtp.host,
            port: notificationSettings.smtp.port,
            user: notificationSettings.smtp.user,
            password: "",
            from_email: notificationSettings.smtp.from_email,
            use_tls: notificationSettings.smtp.use_tls,
            email_to: notificationSettings.smtp.email_to
          },
          webhook: {
            url: notificationSettings.webhook.url,
            header_key: notificationSettings.webhook.header_key,
            header_value: "",
            secret: ""
          }
        });
        setSmtpMasked(notificationSettings.smtp.password_masked);
        setWebhookHeaderMasked(notificationSettings.webhook.header_value_masked);
        setWebhookSecretMasked(notificationSettings.webhook.secret_masked);
        setSmtpStatus(notificationSettings.smtp.status);
        setWebhookStatus(notificationSettings.webhook.status);
        setChannelError(notificationSettings.smtp.last_test_error ?? notificationSettings.webhook.last_test_error ?? null);
        setPolicy(notificationPolicy);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState label="正在加载设置中心" />;

  const saveAi = async () => {
    const saved = await api.saveAiSettings(ai);
    setAiStatus(saved.status);
    setAiMasked(saved.api_key_masked);
    setAiError(saved.last_test_error ?? null);
    setMessage("AI 模型配置已保存。");
  };

  const testAi = async () => {
    const result = await api.testAiSettings(ai);
    setAiStatus(result.status);
    setAiError(result.success ? null : result.message);
    setMessage(result.success ? "AI API 测试成功。" : `AI API 测试失败：${result.message}`);
  };

  const saveNotifications = async () => {
    const saved = await api.saveNotificationSettings(notifications);
    setSmtpStatus(saved.smtp.status);
    setWebhookStatus(saved.webhook.status);
    setSmtpMasked(saved.smtp.password_masked);
    setWebhookHeaderMasked(saved.webhook.header_value_masked);
    setWebhookSecretMasked(saved.webhook.secret_masked);
    setChannelError(null);
    setMessage("通知渠道配置已保存。");
  };

  const testEmail = async () => {
    await saveNotifications();
    const result = await api.testEmail();
    setSmtpStatus(result.status);
    setChannelError(result.success ? null : result.message);
    setMessage(result.success ? "测试邮件已发送。" : `测试邮件失败：${result.message}`);
  };

  const testWebhook = async () => {
    await saveNotifications();
    const result = await api.testWebhook();
    setWebhookStatus(result.status);
    setChannelError(result.success ? null : result.message);
    setMessage(result.success ? "测试 Webhook 已发送。" : `测试 Webhook 失败：${result.message}`);
  };

  const savePolicy = async () => {
    const saved = await api.saveNotificationPolicy(policy);
    setPolicy(saved);
    setMessage("通知策略已保存。");
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="System Configuration"
        title="设置中心"
        description="配置 LLM API、邮件、Webhook 和预警通知策略。敏感字段仅在本地保存，页面与接口回显均使用脱敏信息。"
        icon={Settings}
        meta={
          <>
            <StatusBadge status={aiStatus} label={`AI：${settingStatusLabel[aiStatus] ?? aiStatus}`} />
            <StatusBadge status={smtpStatus} label={`邮件：${settingStatusLabel[smtpStatus] ?? smtpStatus}`} />
            <StatusBadge status={webhookStatus} label={`Webhook：${settingStatusLabel[webhookStatus] ?? webhookStatus}`} />
          </>
        }
      />

      <div className="flex flex-wrap gap-2">
        <TabLink to="/settings/ai" active={active === "ai"} icon={Bot} label="AI 模型配置" />
        <TabLink to="/settings/notifications" active={active === "notifications"} icon={Mail} label="通知渠道配置" />
        <TabLink to="/settings/policy" active={active === "policy"} icon={Settings} label="通知策略配置" />
      </div>

      {message && <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}

      {active === "ai" && (
        <SectionCard title="AI 模型配置" description="支持 DeepSeek / OpenAI-compatible Chat Completions。测试成功后，素材页会启用真实 AI 分析。" icon={Bot} action={<StatusBadge status={aiStatus} label={`当前状态：${settingStatusLabel[aiStatus] ?? aiStatus}`} />}>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <Field label="LLM Base URL">
              <input className="input" value={ai.base_url} onChange={(e) => setAi({ ...ai, base_url: e.target.value })} placeholder="https://api.deepseek.com" />
            </Field>
            <Field label="LLM Model Name">
              <input className="input" value={ai.model} onChange={(e) => setAi({ ...ai, model: e.target.value })} placeholder="deepseek-chat" />
            </Field>
            <Field label="LLM API Key">
              <input className="input" type="password" value={ai.api_key} onChange={(e) => setAi({ ...ai, api_key: e.target.value })} placeholder={aiMasked || "sk-..."} />
              {aiMasked && <p className="mt-1 text-xs text-slate-500">当前已保存：{aiMasked}</p>}
            </Field>
            <Field label="Timeout">
              <input className="input" type="number" min={1} max={180} value={ai.timeout} onChange={(e) => setAi({ ...ai, timeout: Number(e.target.value) })} />
            </Field>
          </div>
          {aiError && <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{aiError}</p>}
          <div className="mt-5 flex flex-wrap gap-3">
            <Button icon={Send} label="测试连接" onClick={testAi} />
            <Button icon={Save} label="保存配置" onClick={saveAi} primary />
          </div>
        </SectionCard>
      )}

      {active === "notifications" && (
        <section className="space-y-4">
          <SectionCard title="站内通知" description="用于工作台弹窗、预警中心和站内消息记录。" icon={ShieldCheck} action={<StatusBadge status="test_success" label="默认开启" />}>
            <p className="mt-3 text-sm leading-6 text-slate-600">站内通知默认开启，不允许关闭，用于工作台弹窗和预警中心。</p>
          </SectionCard>
          <SectionCard title="邮件通知 SMTP 配置" description="配置后可从预警中心发送外部邮件通知；未配置时发送会 skipped，不会崩溃。" icon={Mail} action={<StatusBadge status={smtpStatus} label={`当前状态：${settingStatusLabel[smtpStatus] ?? smtpStatus}`} />}>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <Field label="SMTP Host"><input className="input" value={notifications.smtp.host} onChange={(e) => setNotifications({ ...notifications, smtp: { ...notifications.smtp, host: e.target.value } })} /></Field>
              <Field label="SMTP Port"><input className="input" type="number" value={notifications.smtp.port} onChange={(e) => setNotifications({ ...notifications, smtp: { ...notifications.smtp, port: Number(e.target.value) } })} /></Field>
              <Field label="SMTP User"><input className="input" value={notifications.smtp.user} onChange={(e) => setNotifications({ ...notifications, smtp: { ...notifications.smtp, user: e.target.value } })} /></Field>
              <Field label="SMTP Password"><input className="input" type="password" value={notifications.smtp.password} onChange={(e) => setNotifications({ ...notifications, smtp: { ...notifications.smtp, password: e.target.value } })} placeholder={smtpMasked || ""} />{smtpMasked && <p className="mt-1 text-xs text-slate-500">当前已保存：{smtpMasked}</p>}</Field>
              <Field label="SMTP From"><input className="input" value={notifications.smtp.from_email} onChange={(e) => setNotifications({ ...notifications, smtp: { ...notifications.smtp, from_email: e.target.value } })} /></Field>
              <Field label="默认收件人 email_to"><input className="input" value={notifications.smtp.email_to} onChange={(e) => setNotifications({ ...notifications, smtp: { ...notifications.smtp, email_to: e.target.value } })} /></Field>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={notifications.smtp.use_tls} onChange={(e) => setNotifications({ ...notifications, smtp: { ...notifications.smtp, use_tls: e.target.checked } })} />
                SMTP Use TLS
              </label>
            </div>
            <div className="mt-5 flex flex-wrap gap-3">
              <Button icon={Send} label="测试邮件" onClick={testEmail} />
              <Button icon={Save} label="保存配置" onClick={saveNotifications} primary />
            </div>
          </SectionCard>
          <SectionCard title="Webhook 配置" description="以通用 Webhook 方式接入内部协作系统，不绑定某一个平台。" icon={Webhook} action={<StatusBadge status={webhookStatus} label={`当前状态：${settingStatusLabel[webhookStatus] ?? webhookStatus}`} />}>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              Webhook 可用于接入 OpenClaw / Hermes / 飞书 / 企业微信 / 钉钉等内部协作系统。系统不会写死某一个平台，而是通过通用 Webhook 方式推送预警事件。
            </p>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <Field label="Webhook URL"><input className="input" value={notifications.webhook.url} onChange={(e) => setNotifications({ ...notifications, webhook: { ...notifications.webhook, url: e.target.value } })} /></Field>
              <Field label="Header Key（可选）"><input className="input" value={notifications.webhook.header_key} onChange={(e) => setNotifications({ ...notifications, webhook: { ...notifications.webhook, header_key: e.target.value } })} /></Field>
              <Field label="Header Value（可选）"><input className="input" type="password" value={notifications.webhook.header_value} onChange={(e) => setNotifications({ ...notifications, webhook: { ...notifications.webhook, header_value: e.target.value } })} placeholder={webhookHeaderMasked || ""} /></Field>
              <Field label="Secret（可选）"><input className="input" type="password" value={notifications.webhook.secret} onChange={(e) => setNotifications({ ...notifications, webhook: { ...notifications.webhook, secret: e.target.value } })} placeholder={webhookSecretMasked || ""} /></Field>
            </div>
            {channelError && <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{channelError}</p>}
            <div className="mt-5 flex flex-wrap gap-3">
              <Button icon={Send} label="测试 Webhook" onClick={testWebhook} />
              <Button icon={Save} label="保存配置" onClick={saveNotifications} primary />
            </div>
          </SectionCard>
        </section>
      )}

      {active === "policy" && (
        <SectionCard title="通知策略配置" description="控制哪些风险会弹窗、是否自动发送外部通知，以及是否需要优化师确认。" icon={Settings} action={<StatusBadge status="configured" label="已配置" />}>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {Object.entries(policy).map(([key, value]) => (
              <label key={key} className="flex items-center justify-between gap-4 rounded-lg border border-line p-3 text-sm">
                <span className="text-slate-700">{policyLabel[key] ?? key}</span>
                <input
                  type="checkbox"
                  checked={Boolean(value)}
                  onChange={(e) => setPolicy({ ...policy, [key]: e.target.checked })}
                />
              </label>
            ))}
          </div>
          <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-900">
            工作台站内弹窗可以自动出现；邮件和 Webhook 默认不自动发送。高风险广告操作永远不能自动执行。
          </p>
          <div className="mt-5">
            <Button icon={Save} label="保存策略" onClick={savePolicy} primary />
          </div>
        </SectionCard>
      )}
    </div>
  );
}

const policyLabel: Record<string, string> = {
  popup_severe_decay: "严重衰退是否弹窗",
  popup_waste_risk: "空耗风险是否弹窗",
  popup_suspected_decay: "疑似衰退是否弹窗",
  email_severe_decay: "严重衰退是否发送邮件",
  email_waste_risk: "空耗风险是否发送邮件",
  webhook_severe_decay: "严重衰退是否发送 Webhook",
  webhook_waste_risk: "空耗风险是否发送 Webhook",
  require_confirmation_before_external: "是否需要优化师确认后才发送外部通知"
};

function TabLink({ to, active, icon: Icon, label }: { to: string; active: boolean; icon: LucideIcon; label: string }) {
  return (
    <Link className={`inline-flex h-11 items-center gap-2 rounded-xl border px-3 text-sm font-semibold shadow-subtle transition focus-ring ${active ? "border-teal-200 bg-teal-50 text-brand" : "border-line bg-white text-ink hover:border-brand/40 hover:text-brand"}`} to={to}>
      <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${active ? "bg-white text-brand" : "bg-field text-slate-500"}`}>
        <Icon size={15} aria-hidden="true" />
      </span>
      <span>{label}</span>
    </Link>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
    </label>
  );
}

function Button({ icon: Icon, label, onClick, primary = false }: { icon: LucideIcon; label: string; onClick: () => void; primary?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold focus-ring ${primary ? "bg-brand text-white" : "border border-line bg-white text-ink hover:border-brand hover:text-brand"}`}
    >
      <Icon size={17} aria-hidden="true" />
      {label}
    </button>
  );
}
