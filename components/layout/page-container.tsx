import { cn } from "@/lib/utils"

/** Standard page width and gutters for tenant and business pages. */
export function PageContainer({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("mx-auto w-full max-w-7xl px-4 pt-5 pb-8 md:px-8 md:pt-8", className)} {...props} />
}
