"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Send } from "lucide-react";
import { toast } from "sonner";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errorMessage, formatDateTime } from "@/lib/format";
import type { Row } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog, EmptyState, Field, ListSkeleton, PageHeader } from "@/components/admin/common";
import { ImageUpload } from "@/components/admin/image-upload";
import { LinkEditor, type LinkType } from "@/components/admin/link-editor";

export default function NotificationsPage() {
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [link, setLink] = useState<{ type: LinkType; value: string | null }>({ type: "none", value: null });
  const [confirm, setConfirm] = useState(false);

  const sent = useQuery({
    queryKey: ["notifications"],
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().from("notifications").select("*").is("user_id", null).order("created_at", { ascending: false }).limit(50);
      if (error) throw error;
      return data as Row<"notifications">[];
    },
  });

  const send = useMutation({
    mutationFn: async () => {
      const db = supabaseBrowser();
      const { data: me } = await db.auth.getUser();
      const { error } = await db.from("notifications").insert({
        title: title.trim(), body: body.trim(), image_url: image, link_type: link.type, link_value: link.value, created_by: me.user?.id ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Sent to every customer's inbox");
      setTitle("");
      setBody("");
      setImage(null);
      setLink({ type: "none", value: null });
      void qc.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <>
      <PageHeader title="Notifications" description="Send a message to the in-app inbox of all customers. (Phone push notifications come in v1.)" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>New message</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Field label="Title">
              <Input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Ekadashi special — 10% off pooja items" />
            </Field>
            <Field label="Message">
              <Textarea rows={3} maxLength={400} value={body} onChange={(e) => setBody(e.target.value)} />
            </Field>
            <ImageUpload value={image} onChange={setImage} folder="notifications" aspect="wide" label="Image (optional)" />
            <LinkEditor type={link.type} value={link.value} onChange={(type, value) => setLink({ type, value })} />
            <Button disabled={!title.trim() || send.isPending} onClick={() => setConfirm(true)}>
              <Send /> Send to all customers
            </Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Sent</CardTitle>
          </CardHeader>
          <CardContent>
            {!sent.data ? (
              <ListSkeleton rows={3} />
            ) : sent.data.length === 0 ? (
              <EmptyState icon={<Bell />} title="Nothing sent yet" />
            ) : (
              <ul className="divide-y">
                {sent.data.map((n) => (
                  <li key={n.id} className="py-2.5 text-sm">
                    <p className="font-medium">{n.title}</p>
                    <p className="text-muted-foreground">{n.body}</p>
                    <p className="text-xs text-muted-foreground">{formatDateTime(n.created_at)}</p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Send this to all customers?"
        description="It appears in every customer's inbox right away and can't be unsent."
        confirmLabel="Send"
        onConfirm={() => send.mutateAsync()}
      />
    </>
  );
}
