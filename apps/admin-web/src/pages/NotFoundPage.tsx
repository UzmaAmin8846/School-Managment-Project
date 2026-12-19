import { Link } from "react-router-dom";
import { EmptyState } from "../components/ui";
export default function NotFoundPage() {
  return <EmptyState title="Page not found" description="This page does not exist, or it has not been built yet." action={<Link className="text-brand-600 underline" to="/">Go to overview</Link>} />;
}
