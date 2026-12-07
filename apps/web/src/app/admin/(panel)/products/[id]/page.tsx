"use client";

import { Suspense } from "react";

import { use } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabaseBrowser } from "@/lib/supabase/client";
import { ProductEditor } from "@/components/admin/product-editor";
import { ErrorState, ListSkeleton } from "@/components/admin/common";
import type { Product, ProductImage, Variant } from "@/lib/types";

function EditProductPageInner({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const product = useQuery({
    queryKey: ["product", id],
    staleTime: 0,
    queryFn: async () => {
      const { data, error } = await supabaseBrowser()
        .from("products")
        .select("*, product_variants(*), product_images(*)")
        .eq("id", id)
        .single();
      if (error) throw error;
      return data as unknown as Product & { product_variants: Variant[]; product_images: ProductImage[] };
    },
  });
  if (product.error) return <ErrorState error={product.error} onRetry={() => product.refetch()} />;
  if (!product.data) return <ListSkeleton rows={8} />;
  return <ProductEditor key={product.data.updated_at} existing={product.data} />;
}

export default function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<ListSkeleton rows={8} />}>
      <EditProductPageInner params={params} />
    </Suspense>
  );
}
