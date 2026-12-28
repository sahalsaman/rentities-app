import { Badge } from "@/components/ui/badge";

/** Marks a record the admin has not seen before. */
export function NewChip({ show }: { show: boolean }) {
  return show ? <Badge variant="solid" className="ml-2 align-middle">New</Badge> : null;
}
