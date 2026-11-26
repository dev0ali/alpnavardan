"use client"

import * as React from "react"
import * as PopoverPrimitive from "@radix-ui/react-popover"

import { cn } from "@/lib/utils"

interface PopoverDialogCtxValue {
  triggerRef: React.RefObject<HTMLButtonElement | null>
  dialogEl: HTMLElement | null
}

const PopoverDialogCtx = React.createContext<PopoverDialogCtxValue | null>(null)

function mergeRefs<T>(...refs: Array<React.Ref<T> | undefined>) {
  return (node: T | null) => {
    for (const ref of refs) {
      if (!ref) continue
      if (typeof ref === "function") ref(node)
      else (ref as React.MutableRefObject<T | null>).current = node
    }
  }
}

function Popover({
  modal = false,
  onOpenChange,
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Root>) {
  const triggerRef = React.useRef<HTMLButtonElement | null>(null)
  const [dialogEl, setDialogEl] = React.useState<HTMLElement | null>(null)

  const handleOpenChange = React.useCallback(
    (next: boolean) => {
      if (next && typeof document !== "undefined") {
        setDialogEl(
          (triggerRef.current?.closest('[role="dialog"]') as HTMLElement | null) ?? null
        )
      }
      onOpenChange?.(next)
    },
    [onOpenChange]
  )

  const ctx = React.useMemo(() => ({ triggerRef, dialogEl }), [dialogEl])

  return (
    <PopoverDialogCtx.Provider value={ctx}>
      <PopoverPrimitive.Root
        data-slot="popover"
        modal={modal}
        onOpenChange={handleOpenChange}
        {...props}
      />
    </PopoverDialogCtx.Provider>
  )
}

function PopoverTrigger({
  ref,
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Trigger>) {
  const ctx = React.useContext(PopoverDialogCtx)
  return (
    <PopoverPrimitive.Trigger
      ref={mergeRefs(ctx?.triggerRef, ref)}
      data-slot="popover-trigger"
      {...props}
    />
  )
}

function PopoverContent({
  className,
  align = "center",
  sideOffset = 4,
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Content>) {
  const ctx = React.useContext(PopoverDialogCtx)
  return (
    <PopoverPrimitive.Portal container={ctx?.dialogEl ?? undefined}>
      <PopoverPrimitive.Content
        data-slot="popover-content"
        align={align}
        sideOffset={sideOffset}
        className={cn(
          "bg-popover text-popover-foreground data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 pointer-events-auto z-[60] w-72 origin-(--radix-popover-content-transform-origin) rounded-md border p-4 shadow-md outline-hidden",
          className
        )}
        {...props}
      />
    </PopoverPrimitive.Portal>
  )
}

function PopoverAnchor({
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Anchor>) {
  return <PopoverPrimitive.Anchor data-slot="popover-anchor" {...props} />
}

export { Popover, PopoverTrigger, PopoverContent, PopoverAnchor }
