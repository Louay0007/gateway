"use client"

import * as React from "react"
import { cn } from "cn"
import {
  DayPicker,
  type ClassNames,
  type CustomComponents,
} from "react-day-picker"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"

import { Button, buttonVariants } from "@/components/ui/button"

// react-day-picker 8.x renders a plain `<table>` grid styled through the
// v8 `classNames` keys (`nav_button_previous`, `caption_label`,
// `day_selected`, `head_row`, `cell` …). The v9 keys (`button_previous`,
// `month_caption`, `weekdays`) do not exist in this release. Day cells are
// real `<button>`s emitted by DayPicker itself; they are styled with
// `day` + `day_*` modifier classes rather than a custom DayButton component.
function Calendar({
  className,
  classNames,
  components,
  showOutsideDays = true,
  captionLayout = "buttons",
  buttonVariant = "ghost",
  ...props
}: React.ComponentProps<typeof DayPicker> & {
  buttonVariant?: React.ComponentProps<typeof Button>["variant"]
}) {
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
          months: "relative flex flex-col gap-4 md:flex-row",
          month: "flex w-full flex-col gap-4",
          caption:
            "flex h-(--cell-size) w-full items-center justify-center px-(--cell-size)",
          caption_label: "font-medium select-none text-sm",
          caption_dropdowns:
            "flex h-(--cell-size) w-full items-center justify-center gap-1.5 text-sm font-medium",
          dropdown: "absolute inset-0 bg-popover opacity-0",
          nav: "absolute inset-x-0 top-0 flex w-full items-center justify-between gap-1",
          nav_button: cn(
            buttonVariants({ variant: buttonVariant ?? "ghost" }),
            "size-(--cell-size) p-0 select-none aria-disabled:opacity-50"
          ),
          nav_button_previous: "",
          nav_button_next: "",
          nav_icon: "size-4",
          table: "w-full border-collapse",
          head_row: "flex",
          head_cell:
            "flex-1 rounded-(--cell-radius) text-[0.8rem] font-normal text-muted-foreground select-none",
          row: "mt-2 flex w-full",
          cell: "relative aspect-square h-full w-full rounded-(--cell-radius) p-0 text-center select-none",
          weeknumber:
            "text-[0.8rem] text-muted-foreground select-none",
          button_reset: "appearance-none bg-transparent p-0",
          button: "outline-hidden",
          day: "group/day relative isolate flex aspect-square h-full w-full min-w-(--cell-size) items-center justify-center rounded-(--cell-radius) p-0 text-center text-sm outline-none select-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
          day_selected:
            "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground focus:bg-primary focus:text-primary-foreground",
          day_today: "bg-muted text-foreground",
          day_outside: "text-muted-foreground aria-selected:text-muted-foreground",
          day_disabled: "pointer-events-none opacity-50",
          day_hidden: "invisible",
          day_range_start:
            "z-0 rounded-l-(--cell-radius) bg-primary text-primary-foreground",
          day_range_middle: "rounded-none bg-muted text-foreground",
          day_range_end:
            "z-0 rounded-r-(--cell-radius) bg-primary text-primary-foreground",
          ...classNames,
        } satisfies ClassNames as ClassNames
      }
      components={
        {
          IconLeft: () => <ChevronLeftIcon className="size-4" />,
          IconRight: () => <ChevronRightIcon className="size-4" />,
          ...components,
        } satisfies CustomComponents as CustomComponents
      }
      {...props}
    />
  )
}

export { Calendar }
