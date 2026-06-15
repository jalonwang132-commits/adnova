export function LoadingState({ label = "加载中" }: { label?: string }) {
  return (
    <div className="flex min-h-48 items-center justify-center rounded-lg border border-line bg-white text-sm text-slate-500">
      {label}
    </div>
  );
}

