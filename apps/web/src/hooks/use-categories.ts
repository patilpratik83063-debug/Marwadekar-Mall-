"use client";

import { useQuery } from "@tanstack/react-query";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Category } from "@/lib/types";

export type CategoryTree = Array<Category & { children: Category[] }>;

export function useCategories() {
  return useQuery({
    queryKey: ["categories"],
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().from("categories").select("*").order("sort_order").order("name_en");
      if (error) throw error;
      const all = data as Category[];
      const tree: CategoryTree = all
        .filter((c) => !c.parent_id)
        .map((c) => ({ ...c, children: all.filter((s) => s.parent_id === c.id) }));
      const byId = new Map(all.map((c) => [c.id, c]));
      const bySlug = new Map(all.map((c) => [c.slug, c]));
      return { all, tree, byId, bySlug };
    },
  });
}
