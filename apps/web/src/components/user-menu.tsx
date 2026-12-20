import { signOut } from "@/auth";
import { DeleteAccountButton } from "./delete-account-button";

/** Header account menu: avatar and login, sign out, and delete all my data. No client JS until opened. */
export function UserMenu({ login }: { login: string }) {
  return (
    <details className="relative">
      <summary className="flex h-9 cursor-pointer list-none items-center gap-2 rounded-full border border-[var(--line)] pl-1 pr-3 text-sm">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`https://github.com/${encodeURIComponent(login)}.png?size=48`}
          alt=""
          width={28}
          height={28}
          className="h-7 w-7 rounded-full"
        />
        <span className="max-w-[9rem] truncate">{login}</span>
      </summary>
      <div className="card card-pad absolute right-0 top-11 z-50 w-72 space-y-3">
        <p className="text-sm text-ink-2">Signed in as {login}</p>
        <form
          action={async () => {
            "use server";
            await signOut({ redirectTo: "/" });
          }}
        >
          <button type="submit" className="btn btn-ghost w-full rounded-full">
            Sign out
          </button>
        </form>
        <DeleteAccountButton />
      </div>
    </details>
  );
}
