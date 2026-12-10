"use client";

import { Megaphone, Plus } from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/ui/empty-state";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { IAnnouncement } from "@/app/types";
import AnnouncementFormModal from "../../../components/AnnouncementFormModal";
import { apiFetch } from "@/lib/api";
import AnnouncementCard from "@/components/AnnouncementCard";
import { FullscreenLoader } from "@/components/Loader";

export default function Announcements() {
  const [announcements, setAnnouncements] = useState<IAnnouncement[]>([]);
  const [showAnnouncementModal, setShowAnnouncementModal] = useState(false);
  const [editAnnouncementData, setEditAnnouncementData] = useState<IAnnouncement | null>(null);
  const [showDelete, setShowDelete] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [loader, setLoader] = useState(true);

  const fetchAnnouncements = async () => {
    try {
      setLoader(true);
      const res = await apiFetch(`/api/announcement`);
      if (!res.ok) throw new Error("Failed to fetch announcements");
      const data = await res.json();
      setAnnouncements(data);
    } catch (error) {
      console.error("Error fetching announcements:", error);
    } finally {
      setLoader(false); // ✅ Always runs, even if error occurs
    }
  }

  useEffect(() => {
    fetchAnnouncements();
  }, []);

  const handleSaveAnnouncement = async (data: Partial<IAnnouncement>) => {
    const method = editAnnouncementData ? "PUT" : "POST";
    const url = editAnnouncementData
      ? `/api/announcement?id=${editAnnouncementData._id}`
      : `/api/announcement`;

    await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        ...data,
        // id,
        // unitId
      }),
    });

    setShowAnnouncementModal(false);
    setEditAnnouncementData(null);
    fetchAnnouncements();
  };

  const handleDeleteAnnouncement = async () => {
    if (!deleteId) return;
    await fetch(`/api/announcement?id=${deleteId}`, {
      method: "DELETE",
      credentials: "include",
    });
    setShowDelete(false);
    setDeleteId(null);
    fetchAnnouncements();
  };



  if (loader) return <FullscreenLoader />;

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Broadcast"
        title="Announcements"
        description="Messages your tenants see in their app."
        actions={
          <Button onClick={() => setShowAnnouncementModal(true)}>
            <Plus className="size-4" /> Add
          </Button>
        }
      />

      {/* Announcement List */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {announcements.length > 0 ? (
          announcements.map((announcement) => (
            <AnnouncementCard
              key={announcement._id}
              announcement={announcement}
              onEdit={(i) => {
                setEditAnnouncementData(i);
                setShowAnnouncementModal(true);
              }}
              onDelete={(id) => {
                setDeleteId(id);
                setShowDelete(true);
              }}
            />
          ))
        ) : (
          <EmptyState
            icon={Megaphone}
            className="col-span-full"
            title="No announcements yet"
            description="Post one to tell every tenant about rent dates, repairs or events."
          />
        )}
      </div>

      {/* Announcement Modal */}
      <AnnouncementFormModal
        open={showAnnouncementModal}
        onClose={() => {
          setShowAnnouncementModal(false);
          setEditAnnouncementData(null);
        }}
        onSave={handleSaveAnnouncement}
        editData={editAnnouncementData}
      />


    </PageContainer>
  );
}
