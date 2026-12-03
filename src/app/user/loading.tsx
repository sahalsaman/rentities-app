/** Shared route-loading state for every page in the tenant portal. */
export default function UserLoading() {
  return <main className="mx-auto w-full max-w-5xl animate-pulse space-y-5 p-4 pb-24 sm:p-6 lg:p-10">
    <div className="flex items-center justify-between"><div className="space-y-2"><div className="h-4 w-24 rounded bg-slate-200"/><div className="h-8 w-44 rounded bg-slate-200"/></div><div className="size-10 rounded-2xl bg-slate-200"/></div>
    <div className="h-32 rounded-3xl bg-blue-100"/>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{Array.from({length:4}).map((_,index)=><div key={index} className="h-28 rounded-2xl bg-white shadow-sm ring-1 ring-slate-100"/>)}</div>
    <div className="space-y-3 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-100">{Array.from({length:3}).map((_,index)=><div key={index} className="h-14 rounded-xl bg-slate-100"/>)}</div>
  </main>;
}
