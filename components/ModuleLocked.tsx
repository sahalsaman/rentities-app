"use client";

import Link from "next/link";
import { Lock } from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { moduleLabel } from "@/lib/plan-modules";

interface Props {
  moduleKey: string;
  propertyName?: string;
  planName?: string | null;
  canChangePlan: boolean;
}

/** Shown in place of a page whose module the subscription plan leaves out. */
export default function ModuleLocked({ moduleKey, propertyName, planName, canChangePlan }: Props) {
  return (
    <PageContainer>
      <EmptyState
        icon={Lock}
        title={`${moduleLabel(moduleKey)} isn't in your plan`}
        description={`${propertyName && planName ? `${propertyName} is on the ${planName} plan. ` : ""}${
          canChangePlan ? "Change the plan to use this. Anything you saved before is kept." : "Ask the owner to change the plan."
        }`}
        action={
          canChangePlan ? (
            <Button asChild>
              <Link href="/business/subscription-plan">See plans</Link>
            </Button>
          ) : undefined
        }
      />
    </PageContainer>
  );
}
