import LegalPage from "./LegalPage";
import type { NativeRouteProps } from "./registry";

export default function PrivacyPage(props: NativeRouteProps) {
  return (
    <LegalPage
      {...props}
      closingLabel="Check your text"
      closingLine="The checker runs in your browser — your writing never leaves the page."
    />
  );
}
