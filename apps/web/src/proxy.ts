import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isStaffRole } from "@/lib/auth-ids";

/**
 * 1. Refreshes the Supabase session cookie on every request.
 * 2. Optimistic gate for /admin: only admin/staff/delivery accounts get through.
 *    (Real enforcement is RLS in the database; this just avoids showing the panel shell.)
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet, headers) => {
          for (const { name, value } of toSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
          for (const [k, v] of Object.entries(headers ?? {})) response.headers.set(k, String(v));
        },
      },
    },
  );

  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const path = request.nextUrl.pathname;

  if (path.startsWith("/admin") && path !== "/admin/login") {
    const role = (claims?.app_metadata as { role?: string } | undefined)?.role;
    if (!claims || !isStaffRole(role)) {
      const url = request.nextUrl.clone();
      url.pathname = "/admin/login";
      url.search = claims ? "?error=not_staff" : `?next=${encodeURIComponent(path)}`;
      return NextResponse.redirect(url);
    }
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp3|wav)$).*)"],
};
