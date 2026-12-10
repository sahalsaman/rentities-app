import { NextResponse } from "next/server";
import { SelfRecieveBankOrUpiModel } from "@/models/SelfRecieveBankOrUpi";
import connectMongoDB from "@/lib/db";
import { env } from "@/environment";
import { getTokenValue } from "@/utils/tokenHandler";
import { PaymentRecieverOptions } from "@/utils/contants";
import { deleteFromCloudinary, updateCloudinaryImage } from "@/utils/upload_image";

export async function GET(req, context) {
  const params = await context.params;
  try {
    const user = getTokenValue(req);
    if (!user?.businessId) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    await connectMongoDB();
    const bank = await SelfRecieveBankOrUpiModel.findOne({ _id: params.id, business: user.businessId });
    if (!bank) return NextResponse.json({ message: "Bank not found" }, { status: 404 });
    return NextResponse.json(bank);
  } catch (error) {
    console.error("GET /banks/:id error:", error);
    return NextResponse.json({ message: "Failed to fetch bank" }, { status: 500 });
  }
}


export async function PUT(req, context) {
  const params = await context.params;
  try {
    const user = getTokenValue(req);
    if (!user?.businessId) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    await connectMongoDB();
    const body = await req.json();
    delete body.business;

    const bank = await SelfRecieveBankOrUpiModel.findOne({ _id: params.id, business: user.businessId });
    if (!bank) return NextResponse.json({ message: "Bank not found" }, { status: 404 });

    if (body.qrImage && body.paymentRecieverOption === PaymentRecieverOptions.UPIQR) {
      const image = await updateCloudinaryImage(bank.image?.delete_url, body.qrImage, env.IMAGE_UPI_QR);
      body.value = image?.url
      body.image = image
    }

    const updated = await SelfRecieveBankOrUpiModel.findByIdAndUpdate(params.id, body, { new: true });
    return NextResponse.json(updated);
  } catch (error) {
    console.error("PUT /banks/:id error:", error);
    return NextResponse.json({ message: "Failed to update bank" }, { status: 500 });
  }
}


export async function DELETE(req, context) {
  const params = await context.params;
  try {
    const user = getTokenValue(req);
    if (!user?.businessId) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    await connectMongoDB();

    const bank = await SelfRecieveBankOrUpiModel.findOne({ _id: params.id, business: user.businessId });
    if (!bank) return NextResponse.json({ message: "Bank not found" }, { status: 404 });

    if (bank.value && bank.paymentRecieverOption === PaymentRecieverOptions.UPIQR) {
      await deleteFromCloudinary(bank.image?.delete_url);
    }

    await SelfRecieveBankOrUpiModel.findByIdAndDelete(params.id);
    return NextResponse.json({ message: "Bank deleted successfully" });
  } catch (error) {
    console.error("DELETE /banks/:id error:", error);
    return NextResponse.json({ message: "Failed to delete bank" }, { status: 500 });
  }
}

