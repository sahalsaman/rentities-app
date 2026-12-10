"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { apiFetch } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DetailList } from "./DetailList";

/** View a user and edit their status and remark. */
export function UserDetailDialog({ user, onClose, onSaved }: { user: any | null; onClose: () => void; onSaved: (u: any) => void }) {
  const [active, setActive] = useState("active");
  const [remark, setRemark] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    setActive(user.disabled ? "disabled" : "active");
    setRemark(user.remark || "");
  }, [user]);

  const save = async () => {
    setSaving(true);
    try {
      const res = await apiFetch(`/api/admin/user/${user._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ disabled: active === "disabled", remark }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message);
      onSaved(data);
      toast.success("User updated");
      onClose();
    } catch (e: any) {
      toast.error(e?.message || "Could not update user");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={!!user} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{user ? `${user.firstName || ""} ${user.lastName || ""}`.trim() || "User" : ""}</DialogTitle>
        </DialogHeader>
        {user && (
          <div className="grid gap-4">
            <DetailList
              rows={[
                ["Role", user.role],
                ["Phone", user.phone ? `${user.countryCode || ""} ${user.phone}` : "—"],
                ["Email", user.email],
                ["Address", user.address],
                ["Joined", formatDate(user.createdAt)],
              ]}
            />
            <div className="grid gap-1.5">
              <Label>Status</Label>
              <Select value={active} onValueChange={setActive} disabled={user.deleted}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="disabled">Disabled</SelectItem>
                </SelectContent>
              </Select>
              {user.deleted && <p className="text-xs text-muted-foreground">This account was deleted.</p>}
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="user-remark">Remark</Label>
              <Textarea id="user-remark" rows={3} placeholder="Internal note, not shown to the user" value={remark} onChange={(e) => setRemark(e.target.value)} />
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Close</Button>
          <Button loading={saving} onClick={save}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
