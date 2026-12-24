/** The signed-in or phone-verified person talking to the assistant. */
export type Actor = {
  id: string;
  role: string;
  businessId?: string;
  name: string;
  channel: "whatsapp" | "app";
};

export type AssistantInput = { text?: string; replyId?: string };

/** One answer, independent of where it is shown (WhatsApp or the in-app chat). *Bold* uses WhatsApp's asterisks. */
export type AssistantReply = {
  text: string;
  buttons?: { id: string; title: string }[];
  list?: { button: string; rows: { id: string; title: string; description?: string }[] };
};
