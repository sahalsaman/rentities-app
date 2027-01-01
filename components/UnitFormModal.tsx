"use client";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { IProperty, IUnit } from "@/app/types";
import { useState, useEffect } from "react";
import { FLAT_TYPES, RentFrequency, UnitStatus } from "@/utils/contants";
import { Label } from "@radix-ui/react-label";
import { Textarea } from "./ui/textarea";
import toast from "react-hot-toast";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface Props {
  property: IProperty | null;
  open: boolean;
  onClose: () => void;
  onSave: () => void;
  editData?: IUnit | null;
}


export default function UnitAddEditModal({ property, open, onClose, onSave, editData }: Props) {
  const [formData, setFormData] = useState<Partial<IUnit>>({});
  const [saving, setSaving] = useState(false);

  // Start fresh each time the form opens, so the last entry isn't added again by mistake.
  useEffect(() => {
    if (!open) return;
    if (editData) {
      setFormData(editData);
    } else {
      setFormData({
        frequency: RentFrequency.MONTH,
        status: UnitStatus.AVAILABLE,
        numberOfUnits: 1,
        name: "1",
      });
    }
  }, [editData, open]);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]:
        name === "amount" ||
          name === "advanceAmount" ||
          name === "noOfSlots" ||
          name === "numberOfUnits"
          ? Number(value)
          : value,
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSaveUnit(formData);
  };

  const handleSaveUnit = async (data: Partial<IUnit>) => {
    if (saving) return;
    setSaving(true);
    const method = editData ? "PUT" : "POST";
    const url = editData ? `/api/unit?id=${editData._id}` : `/api/unit`;

    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ ...data, propertyId: property?._id, isMultipleUnit: !editData }),
      });

      const result = await res.json();

      if (!res.ok) {
        toast.error(result?.error || result?.message || "Failed to save unit");
        return;
      }

      toast.success(editData ? "Unit updated successfully" : result.length > 1 ? `${result.length} units added successfully` : "Unit added successfully");
      onSave();
    } catch (err) {
      console.error("Error saving unit:", err);
      toast.error("An error occurred. Please try again.");
    } finally {
      setSaving(false);
    }
  };


  const isHostelOrPG = property?.category?.toLowerCase().includes("hostel") || property?.category?.toLowerCase().includes("pg") || property?.category?.toLowerCase().includes("dormitory") || property?.category?.toLowerCase().includes("Co-Working");
  const isFlatOrApartment = property?.category?.toLowerCase().includes("flat") || property?.category?.toLowerCase().includes("apartment") || property?.category?.toLowerCase().includes("house");

  const units = Number(formData.numberOfUnits) || 1;
  const several = !editData && units > 1;

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <DialogHeader>
          <DialogTitle>{editData ? "Edit Unit" : "Add Unit"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="min-w-0 space-y-4">
          <div>
            <Label htmlFor="floor">Floor*</Label>
            <Select value={formData.floor || "Ground"} onValueChange={(value) => setFormData((prev) => ({ ...prev, floor: value }))}>
              <SelectTrigger id="floor"><SelectValue placeholder="Select floor" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="Ground">Ground floor</SelectItem>
                {Array.from({ length: 20 }, (_, index) => <SelectItem key={index + 1} value={String(index + 1)}>Floor {index + 1}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {!editData && (
            <div>
              <Label htmlFor="numberOfUnits">Number of Units*</Label>
              <Input
                id="numberOfUnits"
                name="numberOfUnits"
                type="number"
                min={1}
                max={100}
                placeholder="eg: 5 (creates 5 units)"
                value={formData.numberOfUnits || ""}
                onChange={handleChange}
                required
              />
            </div>
          )}

          <div>
            <Label htmlFor="name">{several ? "Starting Room Number*" : "Room Number*"}</Label>
            <Input
              id="name"
              name="name"
              type={several ? "number" : "text"}
              min={several ? 0 : undefined}
              placeholder="eg: 101"
              value={formData.name || ""}
              onChange={handleChange}
              required
            />
            {several && /^\d+$/.test(formData.name || "") && (
              <p className="mt-1 text-xs text-muted-foreground">
                Creates rooms {Number(formData.name)} to {Number(formData.name) + units - 1} with the same details. You can edit each one later.
              </p>
            )}
          </div>

          {isHostelOrPG && (
            <div>
              <Label htmlFor="noOfSlots">Number of Slots*</Label>
              <Input id="noOfSlots" name="noOfSlots" type="number" placeholder="eg: 3" value={formData.noOfSlots || ""} onChange={handleChange} required />
            </div>
          )}

          <div>
            <Label htmlFor="description">Description</Label>
            <Textarea id="description" name="description" placeholder="Enter your amenities and services" value={formData.description || ""} onChange={handleChange} />
          </div>

          <div>
            <Label htmlFor="amount">Rent Amount*</Label>
            <div className="flex items-center gap-1">
              {property?.currency}
              <Input id="amount" name="amount" type="number" placeholder="eg: 12000" value={formData.amount || ""} onChange={handleChange} required />
            </div>
          </div>

          <div>
            <Label htmlFor="frequency">Select Rent Duration*</Label>
            <Select value={formData.frequency || undefined} onValueChange={(value) => setFormData((prev) => ({ ...prev, frequency: value as RentFrequency }))}>
              <SelectTrigger id="frequency"><SelectValue placeholder="Select Rent Duration" /></SelectTrigger>
              <SelectContent>{Object.values(RentFrequency).map((type) => <SelectItem key={type} value={type}>{type}</SelectItem>)}</SelectContent>
            </Select>
          </div>

          {isFlatOrApartment && (
            <div>
              <Label htmlFor="type">Select Unit Type*</Label>
              <Select value={formData.type || undefined} onValueChange={(value) => setFormData((prev) => ({ ...prev, type: value }))}>
                <SelectTrigger id="type"><SelectValue placeholder="Select Unit Type" /></SelectTrigger>
                <SelectContent>{FLAT_TYPES.map((flat) => <SelectItem key={flat} value={flat}>{flat}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          )}

          <div>
            <Label htmlFor="advanceAmount">Advance Amount</Label>
            <div className="flex items-center gap-1">
              {property?.currency}
              <Input id="advanceAmount" name="advanceAmount" type="number" placeholder="eg: 12000" value={formData.advanceAmount || ""} onChange={handleChange} />
            </div>
          </div>

          <div>
            <Label htmlFor="status">Status*</Label>
            <Select value={formData.status || undefined} onValueChange={(value) => setFormData((prev) => ({ ...prev, status: value as UnitStatus }))}>
              <SelectTrigger id="status"><SelectValue placeholder="Select unit status" /></SelectTrigger>
              <SelectContent>{Object.values(UnitStatus).map((status) => <SelectItem key={status} value={status}>{status}</SelectItem>)}</SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" className="w-full" variant="blue" disabled={saving}>
              {saving ? "Saving..." : editData ? "Update" : "Submit"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
