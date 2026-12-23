"use client"

import * as React from "react"
import { cn } from "cn"
import {
  DayPicker,
  getDefaultClassNames,
  type ClassNames,
  type CustomComponents,
  type DayButtonProps,
} from "react-day-picker"
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react"

import { Button, buttonVariants } from "@/components/ui/button"

// react-day-picker v9 (the 8.x this file was written against cannot
// coexist with date-fns v4, which @base-ui/react and the gantt need):
// the `classNames` keys were renamed (caption -> month_caption,
// table -> month_grid, head_row -> weekdays, row -> week, cell -> day,
// nav_button -> button_previous/button_next), `captionLayout="buttons"`
// is gone (the default is now "label"), IconLeft/IconRight became a
// single Chevron component keyed by orientation, and the day_* modifier
// classes (day_selected, day_today, ...) no longer exist — v9 puts
// data-selected/data-today/... on the cell and bare modifier keys on
// the cell's class list. The classes below therefore live on a custom
// DayButton that re-derives those data attributes from its `modifiers`
// prop, which is also how shadcn's v9 calendar does it. Visual values
// are the v8 ones, carried over unchanged.
function CalendarDayButton({ className, day, modifiers, ...props }: DayButtonProps) {
  const ref = React.useRef<HTMLButtonElement>(null)
  React.useEffect(() => {
    if (modifiers.focused) ref.current?.focus()
  }, [modifiers.focused])

  return (
    <button
      ref={ref}
      data-day={day.date.toLocaleDateString()}
      data-selected={modifiers.selected || undefined}
      data-today={modifiers.today || undefined}
      data-outside={modifiers.outside || undefined}
      data-disabled={modifiers.disabled || undefined}
      data-range-start={modifiers.range_start || undefined}
      data-range-middle={modifiers.range_middle || undefined}
      data-range-end={modifiers.range_end || undefined}
      className={cn(
        "group/day relative isolate flex aspect-square h-full w-full min-w-(--cell-size) items-center justify-center rounded-(--cell-radius) p-0 text-center text-sm outline-none select-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
        "data-[today=true]:bg-muted data-[today=true]:text-foreground",
        "data-[selected=true]:bg-primary data-[selected=true]:text-primary-foreground data-[selected=true]:hover:bg-primary data-[selected=true]:hover:text-primary-foreground data-[selected=true]:focus:bg-primary data-[selected=true]:focus:text-primary-foreground",
        "data-[range-start=true]:z-0 data-[range-start=true]:rounded-l-(--cell-radius) data-[range-start=true]:bg-primary data-[range-start=true]:text-primary-foreground",
        "data-[range-middle=true]:rounded-none data-[range-middle=true]:bg-primary data-[range-middle=true]:text-primary-foreground",
        "data-[range-end=true]:z-0 data-[range-end=true]:rounded-r-(--cell-radius) data-[range-end=true]:bg-primary data-[range-end=true]:text-primary-foreground",
        "data-[outside=true]:text-muted-foreground data-[outside=true]:aria-selected:text-muted-foreground",
        "data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50",
        className
      )}
      {...props}
    />
  )
}

function Calendar({
  className,
  classNames,
  components,
  showOutsideDays = true,
  captionLayout = "label",
  buttonVariant = "ghost",
  ...props
}: React.ComponentProps<typeof DayPicker> & {
  buttonVariant?: React.ComponentProps<typeof Button>["variant"]
}) {
  const defaultClassNames = getDefaultClassNames()

  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn(
        "group/calendar w-fit bg-background p-2 [--cell-radius:var(--radius-md)] [--cell-size:--spacing(7)] in-data-[slot=card-content]:bg-transparent in-data-[slot=popover-content]:bg-transparent",
        className
      )}
      captionLayout={captionLayout}
      classNames={
        {
          months: cn(
            "relative flex flex-col gap-4 md:flex-row",
            defaultClassNames.months
          ),
          month: cn("flex w-full flex-col gap-4", defaultClassNames.month),
          nav: cn(
            "absolute inset-x-0 top-0 flex w-full items-center justify-between gap-1",
            defaultClassNames.nav
          ),
          button_previous: cn(
            buttonVariants({ variant: buttonVariant ?? "ghost" }),
            "size-(--cell-size) p-0 select-none aria-disabled:opacity-50",
            defaultClassNames.button_previous
          ),
          button_next: cn(
            buttonVariants({ variant: buttonVariant ?? "ghost" }),
            "size-(--cell-size) p-0 select-none aria-disabled:opacity-50",
            defaultClassNames.button_next
          ),
          month_caption: cn(
            "flex h-(--cell-size) w-full items-center justify-center px-(--cell-size)",
            defaultClassNames.month_caption
          ),
          caption_label: cn(
            "font-medium select-none text-sm",
            defaultClassNames.caption_label
          ),
          dropdowns: cn(
            "flex h-(--cell-size) w-full items-center justify-center gap-1.5 text-sm font-medium",
            defaultClassNames.dropdowns
          ),
          dropdown_root: cn(
            "relative has-focus:text-primary",
            defaultClassNames.dropdown_root
          ),
          dropdown: cn(
            "absolute inset-0 bg-popover opacity-0",
            defaultClassNames.dropdown
          ),
          chevron: cn("size-4", defaultClassNames.chevron),
          month_grid: cn("w-full border-collapse", defaultClassNames.month_grid),
          weekdays: cn("flex", defaultClassNames.weekdays),
          weekday: cn(
            "flex-1 rounded-(--cell-radius) text-[0.8rem] font-normal text-muted-foreground select-none",
            defaultClassNames.weekday
          ),
          week: cn("mt-2 flex w-full", defaultClassNames.week),
          week_number: cn(
            "flex-1 text-center text-[0.8rem] text-muted-foreground select-none",
            defaultClassNames.week_number
          ),
          day: cn(
            "relative aspect-square h-full w-full rounded-(--cell-radius) p-0 text-center select-none",
            defaultClassNames.day
          ),
          ...classNames,
        } satisfies Partial<ClassNames> as Partial<ClassNames>
      }
      components={
        {
          DayButton: CalendarDayButton,
          Chevron: ({ className, orientation, size: _size, disabled: _disabled, ...props }) => {
            const Icon =
              orientation === "left"
                ? ChevronLeftIcon
                : orientation === "right"
                  ? ChevronRightIcon
                  : ChevronDownIcon
            return <Icon className={cn("size-4", className)} {...props} />
          },
          ...components,
        } as CustomComponents
      }
      {...props}
    />
  )
}

export { Calendar }
