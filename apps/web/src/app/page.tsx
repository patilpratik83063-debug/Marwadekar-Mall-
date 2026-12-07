import Link from "next/link";

// Placeholder storefront home — built in Phase 3.
export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.png" alt="Marawadekar Mall" className="size-20 rounded-2xl" />
      <h1 className="text-2xl font-semibold">Marawadekar Mall</h1>
      <p className="text-muted-foreground">Online store coming soon.</p>
      <Link href="/admin" className="text-brand underline">Admin panel →</Link>
    </main>
  );
}
