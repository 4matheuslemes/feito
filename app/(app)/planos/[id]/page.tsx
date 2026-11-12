import { Suspense } from "react";
import { PlanDetailView } from "@/components/plan-detail-view";

export default function PlanoDetalhePage() {
  return (
    <Suspense fallback={null}>
      <PlanDetailView />
    </Suspense>
  );
}

