import { CalendarDays } from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/ui/empty-state";

export default function Events() {
  return (
    <PageContainer className="max-w-3xl">
      <PageHeader title="Events" />
      <EmptyState
        icon={CalendarDays}
        title="Coming soon"
        description="Community events at your property will show up here. We're still building this."
      />
    </PageContainer>
  );
}
