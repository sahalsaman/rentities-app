"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {  IBooking } from "@/app/types";
import BookingCard from "../../../components/BookingCard";
import { apiFetch } from "@/lib/api";
import { FullscreenLoader } from "@/components/Loader";
import localStorageServiceSelectedOptions from "@/utils/localStorageHandler";

export default function BookingListPage() {
  const [bookings, setBookings] = useState<IBooking[]>([]);
  const [loader, setLoader] = useState(false);
  const prop=localStorageServiceSelectedOptions.getItem()?.property

  const fetchBookings = () => {
    setLoader(true);
    apiFetch(`/api/list?page=booking&&propertyId=${prop?._id}`)
      .then(res => {
        if (!res.ok) throw new Error("Failed to fetch bookings");
        return res.json();
      })
      .then(data => setBookings(data))
      .catch(err => console.error("Error fetching bookings:", err))
      .finally(() => setLoader(false));
  };


  useEffect(() => {
    fetchBookings();
  }, []);

  if (loader) return <FullscreenLoader />;

  return (
    <div className="p-4 pt-5 md:px-12 lg:px-20 mb-10">
      {/* Unit Header */}
      <div className="flex justify-between items-center  mb-6">
        <div><p className="text-sm font-medium text-primary">Occupancy</p>
          <h1 className="text-2xl font-bold">Bookings</h1><p className="mt-1 text-sm text-muted-foreground">Keep track of everyone currently staying with you.</p>
          {/* <p className="text-muted-foreground">Capacity: {unit.capacity}</p>
          <p className="text-muted-foreground">Price: ${unit.price}</p> */}
        </div>
        {/* <Button onClick={() => setShowBookingModal(true)}>Add Booking</Button> */}
      </div>

      {/* Bookings List */}
      <div>
        {/* <h2 className="text-xl font-semibold mb-3">Bookings</h2> */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {bookings.length > 0 ? (
            bookings.map((booking) => (
              <BookingCard
                key={booking._id}
                booking={booking}
              />
            ))
          ) : (
            <p className="text-muted-foreground">No bookings yet for this unit.</p>
          )}
        </div>
      </div>

    
    </div>
  );
}
