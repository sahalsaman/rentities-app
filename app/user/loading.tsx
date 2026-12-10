import { Skeleton } from "@/components/ui/skeleton";

/** Shared route-loading state for every page in the tenant portal. */
export default function UserLoading() {
  return (
    <main className="mx-auto w-full max-w-3xl space-y-5 px-4 pt-5 md:px-8 md:pt-8" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-36 rounded-2xl" />
      <Skeleton className="h-20 rounded-2xl" />
      <div className="grid grid-cols-4 gap-2">
        {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-2xl" />)}
      </div>
      <div className="space-y-2">
        {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-[74px] rounded-2xl" />)}
      </div>
    </main>
  );
}
