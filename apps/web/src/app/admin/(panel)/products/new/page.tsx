"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ProductEditor } from "@/components/admin/product-editor";
import { ListSkeleton } from "@/components/admin/common";

function NewProduct() {
  const sp = useSearchParams();
  const prefill = {
    name_en: sp.get("name") ?? undefined,
    brand: sp.get("brand") ?? undefined,
    label: sp.get("label") ?? undefined,
    barcode: sp.get("barcode") ?? undefined,
    category_id: sp.get("category") ?? undefined,
  };
  return <ProductEditor prefill={prefill} />;
}

export default function NewProductPage() {
  return (
    <Suspense fallback={<ListSkeleton rows={8} />}>
      <NewProduct />
    </Suspense>
  );
}
