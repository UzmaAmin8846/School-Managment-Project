import { Link } from "react-router-dom";
import { useAuth } from "@school/shared";

export function UnauthorizedPage() {
  const { signOut } = useAuth();
  return <div className="center"><div className="card"><h1>Not authorized</h1>
    <p>Your account cannot access this area.</p>
    <button onClick={() => void signOut()}>Sign out</button> <Link to="/login">Sign in</Link></div></div>;
}
