import { MyRequestsView } from "./MyRequestsView";

// Auth-gated, client-rendered page: nothing to validate for instant navigation.
export const instant = false;

export default function Page() {
  return <MyRequestsView />;
}
