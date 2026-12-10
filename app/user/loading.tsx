/** Shared route-loading state for every page in the tenant portal. */
export default function UserLoading() {
  return <main className="mx-auto w-full max-w-5xl animate-pulse space-y-5 p-4 pb-24 sm:p-6 lg:p-10">
    <div className="flex items-center justify-between"><div className="space-y-2"><div className="h-4 w-24 rounded bg-muted"/><div className="h-8 w-44 rounded bg-muted"/></div><div className="size-10 rounded-2xl bg-muted"/></div>
    <div className="h-32 rounded-3xl bg-primary-soft"/>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{Array.from({length:4}).map((_,index)=><div key={index} className="h-28 rounded-2xl bg-card shadow-sm ring-1 ring-border"/>)}</div>
    <div className="space-y-3 rounded-3xl bg-card p-5 shadow-sm ring-1 ring-border">{Array.from({length:3}).map((_,index)=><div key={index} className="h-14 rounded-xl bg-muted"/>)}</div>
  </main>;
}
