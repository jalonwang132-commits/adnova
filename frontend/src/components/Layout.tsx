import { Bell, ClipboardCheck, LayoutDashboard, LibraryBig, Settings, Sparkles } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { api } from "../api/client";
import type { AISettingsStatus, Alert } from "../types";
import { AIProviderStatus } from "./AIProviderStatus";

const navItems = [
  { to: "/", label: "工作台", description: "今日治理任务", icon: LayoutDashboard },
  { to: "/materials", label: "素材监控", description: "30 天趋势", icon: LibraryBig },
  { to: "/alerts", label: "预警中心", description: "风险处置", icon: Bell },
  { to: "/actions", label: "动作确认", description: "人工边界", icon: ClipboardCheck }
];

const moduleTitles = [
  { prefix: "/materials", title: "素材监控中心" },
  { prefix: "/alerts", title: "预警管理" },
  { prefix: "/actions", title: "动作确认" },
  { prefix: "/settings", title: "系统配置" },
  { prefix: "/", title: "投放治理工作台" }
];

export function Layout() {
  const location = useLocation();
  const [aiStatus, setAiStatus] = useState<AISettingsStatus | null>(null);
  const [alerts, setAlerts] = useState<Alert[]>([]);

  useEffect(() => {
    Promise.all([api.aiStatus(), api.alerts()])
      .then(([status, alertItems]) => {
        setAiStatus(status);
        setAlerts(alertItems);
      })
      .catch(() => {
        setAiStatus(null);
        setAlerts([]);
      });
  }, [location.pathname]);

  const moduleTitle = useMemo(() => {
    return moduleTitles.find((item) => item.prefix !== "/" && location.pathname.startsWith(item.prefix))?.title ?? "投放治理工作台";
  }, [location.pathname]);

  const pendingAlerts = alerts.filter((alert) => alert.status !== "handled").length;
  const isSettingsPage = location.pathname.startsWith("/settings");

  return (
    <div className="min-h-screen bg-field">
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-60 border-r border-line/80 bg-white/95 shadow-subtle backdrop-blur lg:block">
        <div className="flex h-[72px] items-center gap-3 border-b border-line/80 px-4 py-4">
          <span className="relative flex h-11 w-11 items-center justify-center rounded-xl bg-brand text-white shadow-sm">
            <Sparkles size={21} aria-hidden="true" />
            <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-white bg-emerald-400" />
          </span>
          <div className="min-w-0">
            <p className="text-base font-semibold text-ink">AdNova</p>
            <p className="truncate text-xs text-slate-500">AI 投放治理工作台</p>
          </div>
        </div>

        <nav className="space-y-1.5 p-3">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              className={({ isActive }) =>
                [
                  "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition focus-ring",
                  isActive ? "bg-teal-50 text-brand ring-1 ring-teal-100" : "text-slate-600 hover:bg-slate-50 hover:text-ink"
                ].join(" ")
              }
            >
              {({ isActive }) => (
                <>
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${isActive ? "bg-white text-brand shadow-subtle" : "bg-slate-50 text-slate-500 group-hover:text-brand"}`}>
                    <item.icon size={18} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{item.label}</span>
                    <span className="mt-0.5 block truncate text-xs text-slate-400">{item.description}</span>
                  </span>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="absolute bottom-0 left-0 right-0 border-t border-line/80 bg-white p-3">
          <div className="rounded-xl border border-line bg-field p-3">
            <p className="text-xs font-semibold text-ink">AdNova</p>
            <p className="mt-1 text-xs leading-5 text-slate-500">AI 投放治理工作台</p>
          </div>
        </div>
      </aside>

      <header className="sticky top-0 z-10 border-b border-line/80 bg-white/90 backdrop-blur lg:ml-60">
        <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-ink">{moduleTitle}</p>
            <p className="hidden text-xs text-slate-500 sm:block">AI 产品经理作品 Demo · 30 天趋势监控 · 人工确认高风险动作</p>
          </div>

          <div className="hidden flex-1 items-center justify-end gap-2 md:flex">
            <span className="inline-flex h-8 items-center rounded-full border border-teal-100 bg-teal-50 px-3 text-xs font-semibold text-brand">
              AI 产品经理作品 Demo
            </span>
            <AIProviderStatus status={aiStatus} compact />
            <Link to="/alerts" className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-white text-slate-600 shadow-sm transition hover:border-brand/40 hover:text-brand focus-ring" title="通知入口">
              <Bell size={17} aria-hidden="true" />
              {pendingAlerts > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                  {pendingAlerts}
                </span>
              )}
            </Link>
            <Link
              to="/settings/ai"
              className={[
                "inline-flex h-9 w-9 items-center justify-center rounded-lg border shadow-sm transition hover:border-brand/40 hover:text-brand focus-ring",
                isSettingsPage ? "border-brand/40 bg-teal-50 text-brand" : "border-line bg-white text-slate-600"
              ].join(" ")}
              title="设置中心"
              aria-label="设置中心"
            >
              <Settings size={17} aria-hidden="true" />
            </Link>
          </div>

          <nav className="flex items-center gap-1 lg:hidden">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                title={item.label}
                className={({ isActive }) =>
                  [
                    "flex h-9 w-9 items-center justify-center rounded-lg focus-ring",
                    isActive ? "bg-teal-50 text-brand" : "text-slate-600"
                  ].join(" ")
                }
              >
                <item.icon size={18} aria-hidden="true" />
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main className="lg:ml-60">
        <div className="mx-auto max-w-[1480px] px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
