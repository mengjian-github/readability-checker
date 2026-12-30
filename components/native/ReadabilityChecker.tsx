"use client";

import ToolWorkspace from "./ToolWorkspace";
import type { UiStrings } from "@/lib/ui-strings";

export default function ReadabilityChecker({
  t,
  capability,
}: {
  t: UiStrings;
  capability?: string;
}) {
  void capability;
  return <ToolWorkspace t={t} variant="workbench" specId="readability-workbench" />;
}
