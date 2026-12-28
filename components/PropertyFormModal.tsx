'use client';

import { IProperty } from '@/app/types';
import { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input'; // fixed "Inut" typo
import { Label } from '@radix-ui/react-label';
import { CurrencyType, PaymentRecieverOptions, PropertyStatus, PropertyType } from '@/utils/contants';
import { Textarea } from './ui/textarea';
import { Switch } from './ui/switch';
import { apiFetch } from '@/lib/api';
import toast from 'react-hot-toast';
import { propertyAmenities, propertyServices } from '@/utils/data';
import MultiSelect from './ui/multiselect';
import Image from 'next/image';
import imageCompression from "browser-image-compression";
import BankFormModal from './BankFormModal';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { countries } from '@/utils/countries';
import { FormSelect } from "@/components/ui/form-select";

interface PropertyFormModalProps {
  open: boolean;
  onClose: () => void;
  onSave: () => void;
  initialData?: IProperty | null;
}

export default function PropertyFormModal({
  open,
  onClose,
  initialData,
  onSave
}: PropertyFormModalProps) {
const [formData, setFormData] = useState<IProperty>({
  businessId: '', // optional now, but safe to include
  name: '',
  description: '',
  address: '',
  city: '',
  category: PropertyType.FLAT_APARTMENT,
  status: PropertyStatus.ACTIVE,
  state: '',
  floor: '',
  country: '',
  zipCode: '',
  gmapLink: '',
  images: [],
  services: [],
  amenities: [],
  currency: CurrencyType.INR,
  disabled: false,
  displayOnSite: true,
  is_paymentRecieveSelf: true,
  selctedSelfRecieveBankOrUpi: ''
});

  const [banksList, setBanksList] = useState([]);
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [existingImages, setExistingImages] = useState([]);
  const [bankModalOpen, setBankModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showCountrySuggestions, setShowCountrySuggestions] = useState(false);
  const [showCitySuggestions, setShowCitySuggestions] = useState(false);
  const [showStateSuggestions, setShowStateSuggestions] = useState(false);
  const fetchBanks = async () => {
    const res = await apiFetch("/api/banks");
    const data = await res.json();
    if (data.length > 0) {
      setBanksList(data);
    };
  }

  useEffect(() => {
    fetchBanks();
    if (initialData) {
      const location = initialData.location || {};
      setFormData({
        ...initialData,
        address: location.address || initialData.address || '',
        city: location.city || initialData.city || '',
        state: location.state || initialData.state || '',
        country: location.country || initialData.country || '',
        zipCode: location.zipCode || initialData.zipCode || '',
        gmapLink: location.gmapLink || initialData.gmapLink || '',
        displayOnSite: initialData.displayOnSite !== false,
      });
      setExistingImages(initialData?.images as any ?? []);
      
    } else {
      setFormData(prev => ({
        ...prev,
        name: '',
        address: '',
        city: '',
        floor: '',
        displayOnSite: true,
      }));
    }
  }, [initialData]);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSave(formData);
  };

  function resetForm() {
    setFormData(
      {
        businessId: '',
        name: '',
        description: '',
        address: '',
        city: '',
        category: PropertyType.FLAT_APARTMENT,
        status: PropertyStatus.ACTIVE,
        state: "",
        floor: '',
        country: '',
        zipCode: '',
        gmapLink: '',
        images: [],
        services: [],
        amenities: [],
        currency: CurrencyType.INR,
        disabled: false,
        displayOnSite: true,
        is_paymentRecieveSelf: true,
        selctedSelfRecieveBankOrUpi: ""
      }
    );
  }


  const handleSave = async (formData: any) => {
    if (saving) return;
    setSaving(true);
    try {
      let res;
      let base64Images: string[] = [];

      if (imageFiles && imageFiles.length > 0) {
        base64Images = await Promise.all(
          imageFiles.map(
            (file) =>
              new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result as string);
                reader.onerror = reject;
                reader.readAsDataURL(file);
              })
          )
        );
      }

      const payload = {
        ...formData,
        location: {
          type: "Point",
          address: formData.address,
          city: formData.city,
          state: formData.state,
          country: formData.country || "india",
          zipCode: formData.zipCode,
          gmapLink: formData.gmapLink,
        },
        new_images: base64Images,
        existingImages
      };

      if (initialData?._id) {
        res = await fetch(`/api/property?id=${initialData._id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
          headers: { "Content-Type": "application/json" },
        });
      } else {
        res = await fetch("/api/property", {
          method: "POST",
          body: JSON.stringify(payload),
          headers: { "Content-Type": "application/json" },
        });
      }

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || (errorData.code === "PLAN" && errorData.message) || "Failed to save property");
      }

      toast.success(initialData?._id ? "Property updated successfully!" : "Property added successfully!");
      resetForm();
      onSave();
    } catch (error: any) {
      console.error("Save error:", error);
      toast.error(error.message || "Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  };


  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    if (files.length + imageFiles.length+(existingImages.length??0) > 6) {
      toast.error("You can upload a maximum of 6 images.");
      return;
    }

    const compressedImages: File[] = [];

    for (const file of files) {
      try {
        const options = {
          maxSizeMB: 1,
          maxWidthOrHeight: 1280,
          useWebWorker: true,
        };

        let compressedFile = file;
        if (file.size > 1024 * 1024) {
          compressedFile = await imageCompression(file, options);
          toast.success(`Compressed ${file.name} to ${(compressedFile.size / 1024).toFixed(1)} KB`);
        }

        compressedImages.push(compressedFile);
      } catch (err) {
        console.error("Compression failed:", err);
        toast.error(`Failed to compress ${file.name}`);
      }
    }

    setImageFiles((prev) => [...prev, ...compressedImages]);
  };



  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-h-[92vh] w-[calc(100%-1rem)] max-w-2xl overflow-y-auto overscroll-contain rounded-2xl p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle>{initialData ? 'Edit' : 'Add'} Property</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label>Upload Images <span className="text-xs text-muted-foreground mt-1">
              (Max 6 images, each under 1 MB)
            </span>
            </Label>
            <Input
              type="file"
              accept="image/*"
              multiple
              onChange={handleImageChange}
              className="mt-1"
            />

            {(imageFiles.length > 0 || (existingImages?.length ?? 0) > 0)  && (
              <div className="grid grid-cols-3 gap-3 mt-4">
                {existingImages.map((image:any, i) => (
                  <div
                    key={`existing-${i}`}
                    className="relative w-full h-24 border rounded-lg overflow-hidden group"
                  >
                    <Image src={image?.url} alt={`Existing ${i}`} fill className="object-cover" />
              <button
                      type="button"
                      onClick={() =>
                        setExistingImages((prev) => prev.filter((_, index) => index !== i))
                      }
                      className="absolute top-1 right-1 bg-danger text-white text-xs px-2 py-1 rounded-full"
                    >
                      ✕
                    </button>
                  </div>
                ))}
                {imageFiles.map((file, i) => (
                  <div
                    key={i}
                    className="relative w-full h-24 border rounded-lg overflow-hidden group"
                  >
                    {/* Image Preview */}
                    <div className=" w-full h-full">
                      <Image
                        src={URL.createObjectURL(file)}
                        alt={`Preview ${i}`}
                        fill
                        className="object-cover"
                      />
                    </div>

                    {/* ❌ Remove Button */}
                    <button
                      type="button"
                      onClick={() =>
                        setImageFiles((prev) => prev.filter((_, index) => index !== i))
                      }
                      className="absolute top-1 right-1 bg-danger text-white text-xs px-2 py-1 rounded-full   transition-all"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}


          </div>

          <div className="flex items-center space-x-2">
            <Switch
              id="multiple-unit"
              // checked={formData?.is_paymentRecieveSelf || false}
              // onCheckedChange={(checked) =>
              //   setFormData((prev) => ({ ...prev, is_paymentRecieveSelf: checked }))
              // }
              checked={true}
            />
            <Label htmlFor="multiple-unit">Receive Payment Yourself </Label>
          </div>
          {formData?.is_paymentRecieveSelf && (
            <div>
              <Label>Select Bank</Label>
              <div className="flex items-center gap-2">
                <FormSelect
                  name="selctedSelfRecieveBankOrUpi"
                  value={formData.selctedSelfRecieveBankOrUpi || ""}
                  onChange={handleChange}
                  required={formData?.is_paymentRecieveSelf}
                  placeholder={banksList.length > 0 ? "Select Bank/UPI*" : "No Bank/UPI added"}
                  disabled={banksList.length === 0}
                  options={banksList.map((i: any) => ({
                    value: i?._id,
                    label: `${i?.accountHolderName} - ${
                      i?.paymentRecieverOption === PaymentRecieverOptions.BANK
                        ? i?.bankName
                        : i?.paymentRecieverOption
                    }`,
                  }))}
                />

                {/* Add Bank Button */}
                <button
                  type="button"
                  onClick={() => setBankModalOpen(true)}
                  className="px-3 py-1 bg-primary text-xs text-white rounded hover:bg-primary-hover"
                >
                  Add Bank/UPI
                </button>
              </div>
            </div>
          )}


          <Label>Property type*</Label>
          <Select value={formData.category || undefined} onValueChange={(value) => setFormData((prev) => ({ ...prev, category: value as PropertyType }))}><SelectTrigger><SelectValue placeholder="Select a category" /></SelectTrigger><SelectContent>{Object.values(PropertyType).map((type) => <SelectItem key={type} value={type}>{type}</SelectItem>)}</SelectContent></Select>

          <Label>Property name*</Label>
          <Input
            name="name"
            value={formData.name}
            onChange={handleChange}
            placeholder="Property name"
            required
          />
          <Label>Property Overview*</Label>
          <Textarea
            name="description"
            value={formData.description}
            onChange={handleChange}
            placeholder="Enter your amenities and services"
            required
          />
          <Label>Address*</Label>
          <Input
            name="address"
            value={formData.address}
            onChange={handleChange}
            placeholder="Address"
            required
          />      <div>
          <Label>Google Maps link</Label>
          <Input
            name="gmapLink"
            type="url"
            value={formData.gmapLink || ''}
            onChange={handleChange}
            placeholder="https://maps.google.com/..."
          />
          <p className="mt-1 text-xs text-muted-foreground">Optional. Tenants can use this link to navigate directly to the property.</p>
          </div>
          <div>
            <Label htmlFor="property-country">Country*</Label>
            <div className="relative">
              <Input id="property-country" name="country" value={formData.country} onFocus={() => setShowCountrySuggestions(true)} onChange={(event) => { handleChange(event); setShowCountrySuggestions(true); }} placeholder="Search country" required />
              {showCountrySuggestions && (() => { const matches = countries.filter((item) => item.name.toLowerCase().includes((formData.country || "").toLowerCase())).slice(0, 8); return matches.length ? <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-52 overflow-y-auto rounded-xl border border-border bg-card p-1 shadow-xl">{matches.map((item) => <button type="button" key={item.name} className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-primary-soft" onClick={() => { setFormData((prev) => ({ ...prev, country: item.name, city: "" })); setShowCountrySuggestions(false); }}>{item.name}</button>)}</div> : null; })()}
            </div>
          </div>

          <div className="relative">
            <Label htmlFor="property-state">State*</Label>
            <Input id="property-state" name="state" value={formData.state} onFocus={() => setShowStateSuggestions(true)} onChange={(event) => { handleChange(event); setShowStateSuggestions(true); }} placeholder={formData.country ? `Search states in ${formData.country}` : "Select country first"} required />
            {showStateSuggestions && (() => { const country = countries.find((item) => item.name === formData.country); const matches = (country?.states || []).filter((item) => item.toLowerCase().includes((formData.state || "").toLowerCase())).slice(0, 8); return matches.length ? <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-52 overflow-y-auto rounded-xl border border-border bg-card p-1 shadow-xl">{matches.map((item) => <button type="button" key={item} className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-primary-soft" onClick={() => { setFormData((prev) => ({ ...prev, state: item })); setShowStateSuggestions(false); }}>{item}</button>)}</div> : null; })()}
          </div>
          <div className="relative">
            <Label htmlFor="property-city">City*</Label>
            <Input id="property-city" name="city" value={formData.city} onFocus={() => setShowCitySuggestions(true)} onChange={(event) => { handleChange(event); setShowCitySuggestions(true); }} placeholder={formData.country ? `Search cities in ${formData.country}` : "Select country first"} required />
            {showCitySuggestions && formData.country && (() => {
              const country = countries.find((item) => item.name === formData.country);
              const cityList = country ? [...country.cities.tier1, ...country.cities.tier2, ...country.cities.tier3] : [];
              const matches = cityList.filter((item) => item.toLowerCase().includes((formData.city || "").toLowerCase())).slice(0, 8);
              return matches.length ? <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-52 overflow-y-auto rounded-xl border border-border bg-card p-1 shadow-xl">{matches.map((item) => <button type="button" key={item} className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-primary-soft" onClick={() => { setFormData((prev) => ({ ...prev, city: item })); setShowCitySuggestions(false); }}>{item}</button>)}</div> : null;
            })()}
          </div>

          <Label>Amenities</Label>
                <MultiSelect
  options={propertyAmenities.map((a) => ({
    label: a.name,
    value: a.value,
  }))}
  value={formData.amenities ?? []} // ✅ fallback
  onChange={(val) =>
    setFormData((prev) => ({ ...prev, amenities: val }))
  }
  placeholder="Select amenities"
/>
          <Label>Services</Label>


<MultiSelect
  options={propertyServices.map((s) => ({
    label: s.name,
    value: s.value,
  }))}
  value={formData.services ?? []} // ✅ fallback
  onChange={(val) =>
    setFormData((prev) => ({ ...prev, services: val }))
  }
  placeholder="Select services"
/>


          <Label>Status*</Label>
          <Select value={formData.status || undefined} onValueChange={(value) => setFormData((prev) => ({ ...prev, status: value as PropertyStatus }))}><SelectTrigger><SelectValue placeholder="Select a status" /></SelectTrigger><SelectContent>{Object.values(PropertyStatus).map((type) => <SelectItem key={type} value={type}>{type}</SelectItem>)}</SelectContent></Select>


          <div className="flex items-start gap-3 rounded-xl border border-border p-3">
            <input
              id="property-display-on-site"
              type="checkbox"
              className="mt-0.5 size-5 shrink-0 cursor-pointer accent-primary"
              checked={formData.displayOnSite !== false}
              onChange={(e) => setFormData((prev) => ({ ...prev, displayOnSite: e.target.checked }))}
              aria-describedby="property-display-on-site-help"
            />
            <div>
              <Label htmlFor="property-display-on-site" className="cursor-pointer">Display on the site</Label>
              <p id="property-display-on-site-help" className="mt-0.5 text-xs text-muted-foreground">Show this property on rentities.in/properties.</p>
            </div>
          </div>

          <Label>Currency*</Label>
          <Select value={formData.currency || "₹"} onValueChange={(value) => setFormData((prev) => ({ ...prev, currency: value as CurrencyType }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{Object.entries(CurrencyType).map(([code, symbol]) => <SelectItem key={code} value={symbol}>{code} - {symbol}</SelectItem>)}</SelectContent></Select>

          <div className="w-full grid grid-cols-2 gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" className='w-full' variant="blue" loading={saving}>
              {initialData ? 'Update' : 'Submit'}
            </Button>
          </div>
        </form>
      </DialogContent>
      <BankFormModal open={bankModalOpen} onClose={() => setBankModalOpen(false)} onSave={() => { setBankModalOpen(false); fetchBanks(); }} />
    </Dialog >
  );
}
