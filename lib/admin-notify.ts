import AdminNotificationModel from "@/models/AdminNotification";

/** Adds a notification for the admin console. Never throws: a failed notification must not break the caller. */
export async function notifyAdmin(n: { type?: string; title: string; message?: string; href?: string }) {
  try {
    await AdminNotificationModel.create(n);
  } catch (error) {
    console.error("notifyAdmin failed:", error);
  }
}
