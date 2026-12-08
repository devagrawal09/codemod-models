import { withAuth } from "@workos-inc/authkit-nextjs";

export async function Page() {
  const { user } = await withAuth({ ensureSignedIn: true });
  return <div>{user.id}</div>;
}
