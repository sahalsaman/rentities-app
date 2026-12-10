"use client";

import { formatDate } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DetailList } from "./DetailList";

/** Read-only details of a user. */
export function UserDetailDialog({ user, onClose }: { user: any | null; onClose: () => void }) {
  return (
    <Dialog open={!!user} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{user ? `${user.firstName || ""} ${user.lastName || ""}`.trim() || "User" : ""}</DialogTitle>
        </DialogHeader>
        {user && (
          <DetailList
            rows={[
              ["Role", user.role],
              ["Phone", user.phone ? `${user.countryCode || ""} ${user.phone}` : "—"],
              ["Email", user.email],
              ["Address", user.address],
              ["Status", user.deleted ? "Deleted" : user.disabled ? "Disabled" : "Active"],
              ["Joined", formatDate(user.createdAt)],
            ]}
          />
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
