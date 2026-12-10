"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

export type FormSelectOption = {
  value: string
  label: React.ReactNode
  disabled?: boolean
}

type FormSelectProps = {
  name?: string
  id?: string
  value?: string | null
  options: FormSelectOption[]
  placeholder?: string
  required?: boolean
  disabled?: boolean
  className?: string
  size?: "sm" | "default"
  /** Called with the picked value. */
  onValueChange?: (value: string) => void
  /**
   * Called with a change-event-like object ({ target: { name, value } }) so form
   * handlers written for a native <select> keep working unchanged.
   */
  onChange?: (event: React.ChangeEvent<HTMLSelectElement>) => void
}

/**
 * The shadcn Select with a native-select style API: a flat options list,
 * a placeholder for the empty value, and an event-shaped onChange.
 * Radix renders a hidden native select, so `name` and `required` still take
 * part in form submission and validation.
 */
export function FormSelect({
  name,
  id,
  value,
  options,
  placeholder = "Select",
  required,
  disabled,
  className,
  size,
  onValueChange,
  onChange,
}: FormSelectProps) {
  // Radix does not allow an item with an empty value; "" shows the placeholder.
  const items = options.filter((o) => o.value !== "")

  const handleChange = (next: string) => {
    onValueChange?.(next)
    onChange?.({
      target: { name: name ?? "", value: next, type: "select-one" },
      currentTarget: { name: name ?? "", value: next, type: "select-one" },
    } as unknown as React.ChangeEvent<HTMLSelectElement>)
  }

  return (
    <Select
      name={name}
      value={value ?? ""}
      onValueChange={handleChange}
      required={required}
      disabled={disabled}
    >
      <SelectTrigger id={id} size={size} className={cn("w-full", className)}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {items.map((o) => (
          <SelectItem key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
