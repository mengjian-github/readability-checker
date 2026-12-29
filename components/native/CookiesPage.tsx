import LegalPage from "./LegalPage";
import type { NativeRouteProps } from "./registry";

export default function CookiesPage(props: NativeRouteProps) {
  return (
    <LegalPage
      {...props}
      closingLabel="Back to the checker"
      closingLine="No banner, no tracking pop-up — the tool sets no cookies of its own."
    />
  );
}
