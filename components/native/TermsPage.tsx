import LegalPage from "./LegalPage";
import type { NativeRouteProps } from "./registry";

export default function TermsPage(props: NativeRouteProps) {
  return (
    <LegalPage
      {...props}
      closingLabel="Use the checker"
      closingLine="The tool is free to use, in your browser, with no account."
    />
  );
}
