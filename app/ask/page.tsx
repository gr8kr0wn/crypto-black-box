import { Suspense } from "react";
import AskChat from "@/components/AskChat";

export default function AskPage() {
  return (
    <Suspense>
      <AskChat />
    </Suspense>
  );
}
