"use client";

import ToolWorkspace from "./ToolWorkspace";
import type { UiStrings } from "@/lib/ui-strings";

export default function FleschKincaidCalculator({
  t,
  capability,
}: {
  t: UiStrings;
  capability?: string;
}) {
  void capability;
  return <ToolWorkspace t={t} variant="formula" specId="flesch-kincaid-calculator" />;
}
