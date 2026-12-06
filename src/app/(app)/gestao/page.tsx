import { Suspense } from "react";
import { LoadingState } from "@/components/common";
import GestaoPage from "@/features/gestao/GestaoPage";

export default function Page() {
  return <Suspense fallback={<LoadingState />}><GestaoPage /></Suspense>;
}
