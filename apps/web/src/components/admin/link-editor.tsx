"use client";

import { useQuery } from "@tanstack/react-query";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useCategories } from "@/hooks/use-categories";
import type { Enum } from "@/lib/types";
import { Input } from "@/components/ui/input";
import { Field, NativeSelect } from "./common";

export type LinkType = Enum<"link_type">;

/** Where a banner / strip goes when tapped. Values: category slug, product slug, collection id, URL or search text. */
export function LinkEditor({
  type,
  value,
  onChange,
}: {
  type: LinkType;
  value: string | null;
  onChange: (type: LinkType, value: string | null) => void;
}) {
  const cats = useCategories();
  const collections = useQuery({
    queryKey: ["collections", "mini"],
    queryFn: async () => (await supabaseBrowser().from("collections").select("id, name").order("sort_order")).data ?? [],
  });

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="When tapped, open">
        <NativeSelect value={type} onChange={(e) => onChange(e.target.value as LinkType, null)}>
          <option value="none">Nothing</option>
          <option value="category">A category</option>
          <option value="collection">A collection</option>
          <option value="product">A product (URL name)</option>
          <option value="search">Search results</option>
          <option value="url">A web link</option>
        </NativeSelect>
      </Field>
      {type === "category" ? (
        <Field label="Category">
          <NativeSelect value={value ?? ""} onChange={(e) => onChange(type, e.target.value || null)}>
            <option value="">Choose…</option>
            {cats.data?.tree.map((c) => (
              <optgroup key={c.id} label={c.name_en}>
                <option value={c.slug}>{c.name_en}</option>
                {c.children.map((s) => (
                  <option key={s.id} value={s.slug}>
                    — {s.name_en}
                  </option>
                ))}
              </optgroup>
            ))}
          </NativeSelect>
        </Field>
      ) : type === "collection" ? (
        <Field label="Collection">
          <NativeSelect value={value ?? ""} onChange={(e) => onChange(type, e.target.value || null)}>
            <option value="">Choose…</option>
            {(collections.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
      ) : type === "none" ? null : (
        <Field label={type === "product" ? "Product URL name (slug)" : type === "search" ? "Search for" : "Web address"}>
          <Input value={value ?? ""} onChange={(e) => onChange(type, e.target.value || null)} placeholder={type === "url" ? "https://…" : ""} />
        </Field>
      )}
    </div>
  );
}

/** <input type="datetime-local"> ↔ ISO helpers (local time). */
export function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export function fromLocalInput(v: string): string | null {
  return v ? new Date(v).toISOString() : null;
}
