"use client";

import { useDeferredValue, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, X } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

type Mini = { id: string; name_en: string; thumbnail_url: string | null };

/** Search-and-pick list of products (for collections and manual rails). Order = selection order. */
export function ProductPicker({ value, onChange }: { value: string[]; onChange: (ids: string[]) => void }) {
  const [search, setSearch] = useState("");
  const q = useDeferredValue(search.trim().toLowerCase());

  const selected = useQuery({
    queryKey: ["products", "mini", value],
    queryFn: async () => {
      if (!value.length) return [] as Mini[];
      const { data } = await supabaseBrowser().from("products").select("id, name_en, thumbnail_url").in("id", value);
      const byId = new Map((data ?? []).map((p) => [p.id, p]));
      return value.map((id) => byId.get(id)).filter(Boolean) as Mini[];
    },
  });

  const results = useQuery({
    queryKey: ["products", "picker", q],
    enabled: q.length >= 2,
    queryFn: async () => {
      const { data } = await supabaseBrowser()
        .from("products")
        .select("id, name_en, thumbnail_url")
        .ilike("search_text", `%${q.replace(/[%,()]/g, "")}%`)
        .limit(12);
      return (data ?? []) as Mini[];
    },
  });

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input placeholder="Search products to add" className="pl-8" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {q.length >= 2 && results.data ? (
        <ul className="max-h-48 overflow-y-auto rounded-lg border">
          {results.data.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                disabled={value.includes(p.id)}
                className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-sm hover:bg-muted disabled:opacity-40"
                onClick={() => onChange([...value, p.id])}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {p.thumbnail_url ? <img src={p.thumbnail_url} alt="" className="size-7 rounded" /> : null}
                {p.name_en}
              </button>
            </li>
          ))}
          {results.data.length === 0 ? <li className="px-2 py-2 text-sm text-muted-foreground">No matches</li> : null}
        </ul>
      ) : null}
      <ul className="flex flex-wrap gap-1.5">
        {(selected.data ?? []).map((p) => (
          <li key={p.id} className="flex items-center gap-1 rounded-full border bg-muted/50 py-0.5 pr-0.5 pl-2 text-xs">
            {p.name_en}
            <Button type="button" variant="ghost" size="icon-xs" onClick={() => onChange(value.filter((id) => id !== p.id))} aria-label={`Remove ${p.name_en}`}>
              <X />
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
