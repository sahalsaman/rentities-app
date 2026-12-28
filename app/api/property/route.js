import { NextRequest, NextResponse } from "next/server";

import connectMongoDB from "@/lib/db";
import PropertyModel from "@/models/Property";
import { getTokenValue } from "@/utils/tokenHandler";
import { SubscritptionStatus, UserRoles } from "@/utils/contants";
import { BusinessModel } from "@/models/Business";
import { deleteFromCloudinary, uploadToCloudinary } from "@/utils/upload_image";
import { env } from "@/environment";
import { propertyLimitMessage } from "@/lib/plan-access";
import { reminderSettingsUpdate } from "@/lib/property-reminders";



// GET all properties for logged-in user
export async function GET(request) {
  try {
    const user = getTokenValue(request);

    if (!user?.businessId && user?.role !== UserRoles.ADMIN) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }
    if (!user.role) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }
    const propertyId = new URL(request.url).searchParams.get("propertyId");
    const status = new URL(request.url).searchParams.get("status");

    await connectMongoDB();

    if (user.role == UserRoles.ADMIN) {
      let properties = await PropertyModel.find().populate('businessId', 'name').sort({ createdAt: -1 }).lean();
      return NextResponse.json(properties, { status: 200 });
    }
    const filter = {
      businessId: user.businessId,
      deleted: false,
      disabled: false,
    }
    if (status) {
      filter.status = status
    }
    if (propertyId) {
      const property = await PropertyModel.find({ _id: propertyId, ...filter });
      return NextResponse.json(property[0] || null);
    } else {
      if (user.role === UserRoles.MANAGER) {
        const properties = await PropertyModel.find({
          managers: user.id,
        })
        return NextResponse.json(properties);
      } else {
        const properties = await PropertyModel.find(filter);
        return NextResponse.json(properties);
      }

    }
  } catch (err) {
    return NextResponse.json(
      { message: "Failed to fetch properties", details: err.message },
      { status: 500 }
    );
  }
}

// POST new property
export async function POST(request) {
  const user = getTokenValue(request);
  if (!user?.businessId && user?.role !== UserRoles.ADMIN) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  await connectMongoDB();
  const body = await request.json();

  try {

    const business = await BusinessModel.findById(user.businessId)
    if (!business?.subscription || business?.subscription?.status === SubscritptionStatus.EXPIRED) {
      return NextResponse.json({ message: "Business subscription expired" }, { status: 403 });
    }

    const limitMessage = await propertyLimitMessage(user.businessId, body.category);
    if (limitMessage) return NextResponse.json({ message: limitMessage, code: "PLAN" }, { status: 403 });

    if (!body.selctedSelfRecieveBankOrUpi) {
      delete body.selctedSelfRecieveBankOrUpi;
    }

    if (body?.new_images?.length) {
      const uploadedImages = [];

      for (const image of body.new_images) {
        const uploaded = await uploadToCloudinary(image, env.IMAGE_PROPERTIES);
        if (uploaded?.url) {
          uploadedImages.push(uploaded);
        }
      }

      body.images = uploadedImages;
    }

    // These keys are transport-only and must never be persisted.
    delete body.new_images;
    delete body.existingImages;
    // Billing fields are set by the admin (special price) or the plan change endpoint, never on create.
    delete body.subscriptionUnitPrice;
    delete body.subscriptionPlanId;



    const property = await PropertyModel.create({
      ...body,
      businessId: user.businessId,
    });
    return NextResponse.json(
      { message: "Property added", property },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { message: "Failed to add property", details: err.message },
      { status: 400 }
    );
  }
}

// PUT update property by id (only if owned by user)
export async function PUT(request) {
  const user = getTokenValue(request);
  if (!user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const id = new URL(request.url).searchParams.get("id");
  if (!id) {
    return NextResponse.json({ message: "Missing property ID" }, { status: 400 });
  }

  await connectMongoDB();
  const body = await request.json();
  const allowedFields = ["name", "description", "amenities", "services", "location", "floor", "status", "category", "currency", "is_paymentRecieveSelf", "selctedSelfRecieveBankOrUpi", "new_images", "existingImages", "displayOnSite", "reminderSettings"];
  for (const key of Object.keys(body)) if (!allowedFields.includes(key)) delete body[key];
  if ("reminderSettings" in body) {
    Object.assign(body, reminderSettingsUpdate(body.reminderSettings));
    delete body.reminderSettings;
  }
  try {
    const existinProperty = await PropertyModel.findOne(
      { _id: id, businessId: user.businessId }
    );
    if (!existinProperty) {
      return NextResponse.json({ message: "Not found " }, { status: 404 });
    }
    if (body.category && body.category !== existinProperty.category) {
      // Another type has its own plans and limits
      const limitMessage = await propertyLimitMessage(user.businessId, body.category, existinProperty.subscriptionPlanId, id);
      if (limitMessage) return NextResponse.json({ message: limitMessage, code: "PLAN" }, { status: 403 });
    }
    if (body?.new_images?.length) {
      const uploadedImages = [];

      for (const image of body.new_images) {
        const uploaded = await uploadToCloudinary(image, env.IMAGE_PROPERTIES);
        if (uploaded?.url) {
          uploadedImages.push(uploaded);
        }
      }

      body.images = uploadedImages;
    }

    if (Array.isArray(body?.existingImages)) {
      const existingUrls = body.existingImages.map((image) =>
        typeof image === "string" ? image : image?.url
      ).filter(Boolean);
      const deletedImages = existinProperty.images.filter(
        (img) => !existingUrls.includes(img.url)
      );

      if (deletedImages.length) {
        for (const img of deletedImages) {
          await deleteFromCloudinary(img.delete_url);
        }
      }

      // Keep only existing + new uploaded images
      body.images = [
        ...(body.images || []),
        ...body.existingImages
      ];
    }
    delete body.new_images;
    delete body.existingImages;

    const updated = await PropertyModel.findOneAndUpdate(
      { _id: id, businessId: user.businessId }, // ensure ownership
      body,
      { new: true }
    );
    if (!updated) {
      return NextResponse.json({ message: "Not found or not authorized" }, { status: 404 });
    }
    return NextResponse.json({ message: "Property updated", updated });
  } catch (err) {
    return NextResponse.json(
      { message: "Failed to update property", details: err.message },
      { status: 400 }
    );
  }
}

// DELETE property by id (only if owned by user)
export async function DELETE(request) {
  const user = getTokenValue(request);
  if (!user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const id = new URL(request.url).searchParams.get("id");
  if (!id) {
    return NextResponse.json({ message: "Missing property ID" }, { status: 400 });
  }

  try {
    await connectMongoDB();
    const deleted = await PropertyModel.findOneAndDelete({
      _id: id,
      businessId: user.businessId, // ensure ownership
    });
    if (!deleted) {
      return NextResponse.json({ message: "Not found or not authorized" }, { status: 404 });
    }
    return NextResponse.json({ message: "Property deleted" });
  } catch (err) {
    return NextResponse.json(
      { message: "Failed to delete property", details: err.message },
      { status: 500 }
    );
  }
}
