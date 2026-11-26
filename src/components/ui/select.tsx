"use client"

import * as React from "react"
import * as PopoverPrimitive from "@radix-ui/react-popover"
import { CheckIcon, ChevronDownIcon, ChevronUpIcon } from "lucide-react"

import { cn } from "@/lib/utils"

interface SelectContextValue {
  value: string | undefined
  onSelect: (val: string) => void
  open: boolean
  setOpen: (open: boolean) => void
  dir?: "rtl" | "ltr"
  disabled?: boolean
  triggerRef: React.RefObject<HTMLButtonElement | null>
  dialogEl: HTMLElement | null
  listboxId: string
  itemLabels: Map<string, React.ReactNode>
}

const SelectContext = React.createContext<SelectContextValue | null>(null)

function mergeRefs<T>(...refs: Array<React.Ref<T> | undefined>) {
  return (node: T | null) => {
    for (const ref of refs) {
      if (!ref) continue
      if (typeof ref === "function") ref(node)
      else (ref as React.MutableRefObject<T | null>).current = node
    }
  }
}

function SelectGroup({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      role="group"
      data-slot="select-group"
      className={cn("flex flex-col", className)}
      {...props}
    />
  )
}

function SelectValue({
  placeholder,
  children,
  className,
  ...props
}: React.ComponentProps<"span"> & {
  placeholder?: React.ReactNode
}) {
  const ctx = React.useContext(SelectContext)
  const hasValue = ctx?.value !== undefined && ctx.value !== ""
  const label =
    children !== undefined
      ? children
      : ctx?.value !== undefined && ctx.itemLabels.has(ctx.value)
        ? ctx.itemLabels.get(ctx.value)
        : hasValue
          ? ctx?.value
          : placeholder

  return (
    <span
      data-slot="select-value"
      className={cn("min-w-0 truncate", className)}
      {...props}
    >
      {label ?? null}
    </span>
  )
}

function SelectTrigger({
  className,
  size = "default",
  children,
  disabled: triggerDisabled,
  ref,
  ...props
}: React.ComponentProps<"button"> & {
  size?: "sm" | "default"
}) {
  const ctx = React.useContext(SelectContext)
  const disabled = Boolean(triggerDisabled || ctx?.disabled)
  const isPlaceholder =
    ctx?.value === undefined || ctx.value === "" || !ctx.itemLabels.has(ctx.value)

  return (
    <PopoverPrimitive.Trigger asChild>
      <button
        ref={mergeRefs(ctx?.triggerRef, ref)}
        type="button"
        role="combobox"
        dir={ctx?.dir}
        disabled={disabled}
        aria-expanded={Boolean(ctx?.open)}
        aria-controls={ctx?.listboxId}
        aria-haspopup="listbox"
        data-slot="select-trigger"
        data-size={size}
        data-state={ctx?.open ? "open" : "closed"}
        data-placeholder={isPlaceholder ? "" : undefined}
        className={cn(
          "border-input data-[placeholder]:text-muted-foreground [&_svg:not([class*='text-'])]:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive dark:bg-input/30 dark:hover:bg-input/50 flex w-fit cursor-pointer items-center justify-between gap-2 rounded-md border bg-transparent px-3 py-2 text-sm whitespace-nowrap shadow-xs transition-[color,box-shadow] outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50 data-[size=default]:h-9 data-[size=sm]:h-8 *:data-[slot=select-value]:line-clamp-1 *:data-[slot=select-value]:flex *:data-[slot=select-value]:items-center *:data-[slot=select-value]:gap-2 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
          className
        )}
        {...props}
      >
        {children}
        <ChevronDownIcon className="size-4 opacity-50" aria-hidden="true" />
      </button>
    </PopoverPrimitive.Trigger>
  )
}

function SelectContent({
  className,
  children,
  position: _position = "popper",
  side = "bottom",
  align = "start",
  sideOffset = 4,
  avoidCollisions,
  ...props
}: Omit<React.ComponentProps<typeof PopoverPrimitive.Content>, "children"> & {
  children?: React.ReactNode
  position?: "popper" | "item-aligned"
}) {
  void _position
  const ctx = React.useContext(SelectContext)
  const listRef = React.useRef<HTMLDivElement | null>(null)
  const open = Boolean(ctx?.open)

  React.useEffect(() => {
    if (!open) return
    const raf = requestAnimationFrame(() => {
      const selectedEl = listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')
      selectedEl?.scrollIntoView({ block: "nearest" })
    })
    return () => cancelAnimationFrame(raf)
  }, [open])

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(
      listRef.current?.querySelectorAll<HTMLButtonElement>('[role="option"]:not([disabled])') ?? []
    )
    if (items.length === 0) return
    const idx = items.findIndex((el) => el === document.activeElement)
    if (e.key === "ArrowDown") {
      e.preventDefault()
      items[(idx + 1) % items.length]?.focus()
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      items[(idx - 1 + items.length) % items.length]?.focus()
    } else if (e.key === "Home") {
      e.preventDefault()
      items[0]?.focus()
    } else if (e.key === "End") {
      e.preventDefault()
      items[items.length - 1]?.focus()
    }
  }

  return (
    <PopoverPrimitive.Portal container={ctx?.dialogEl ?? undefined}>
      <PopoverPrimitive.Content
        data-slot="select-content"
        dir={ctx?.dir ?? "rtl"}
        side={side}
        align={align}
        sideOffset={sideOffset}
        avoidCollisions={avoidCollisions ?? Boolean(ctx?.dialogEl)}
        onOpenAutoFocus={(e) => e.preventDefault()}
        className={cn(
          "bg-popover text-popover-foreground data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 scrollbar-slim pointer-events-auto relative z-[60] max-h-64 min-w-[max(8rem,var(--radix-popover-trigger-width))] origin-(--radix-popover-content-transform-origin) overflow-x-hidden overflow-y-auto rounded-md border p-1 shadow-md outline-hidden",
          className
        )}
        {...props}
      >
        <div
          id={ctx?.listboxId}
          ref={listRef}
          role="listbox"
          onKeyDown={handleKeyDown}
          className="flex flex-col gap-0.5"
        >
          {children}
        </div>
      </PopoverPrimitive.Content>
    </PopoverPrimitive.Portal>
  )
}

function SelectLabel({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="select-label"
      className={cn("text-muted-foreground px-2 py-1.5 text-xs", className)}
      {...props}
    />
  )
}

function SelectItem({
  className,
  children,
  value,
  disabled,
  textValue: _textValue,
  onClick,
  ...props
}: Omit<React.ComponentProps<"button">, "value"> & {
  value: string
  textValue?: string
}) {
  void _textValue
  const ctx = React.useContext(SelectContext)
  const selected = ctx?.value === value

  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      data-slot="select-item"
      data-state={selected ? "checked" : "unchecked"}
      data-disabled={disabled ? "" : undefined}
      disabled={disabled}
      onClick={(e) => {
        onClick?.(e)
        if (!disabled) ctx?.onSelect(value)
      }}
      className={cn(
        "hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground [&_svg:not([class*='text-'])]:text-muted-foreground relative flex w-full cursor-pointer items-center gap-2 rounded-sm py-1.5 pr-8 pl-2 text-right text-sm outline-hidden select-none disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        selected && "bg-accent/60 font-medium text-accent-foreground",
        className
      )}
      {...props}
    >
      <span className="absolute right-2 flex size-3.5 items-center justify-center">
        {selected ? <CheckIcon className="size-4" aria-hidden="true" /> : null}
      </span>
      <span className="flex min-w-0 flex-1 items-center gap-2 text-right">{children}</span>
    </button>
  )
}

function SelectSeparator({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      role="separator"
      data-slot="select-separator"
      className={cn("bg-border pointer-events-none -mx-1 my-1 h-px", className)}
      {...props}
    />
  )
}

function SelectScrollUpButton({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="select-scroll-up-button"
      className={cn("hidden items-center justify-center py-1", className)}
      {...props}
    >
      <ChevronUpIcon className="size-4" />
    </div>
  )
}

function SelectScrollDownButton({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="select-scroll-down-button"
      className={cn("hidden items-center justify-center py-1", className)}
      {...props}
    >
      <ChevronDownIcon className="size-4" />
    </div>
  )
}

function extractSelectItems(
  children: React.ReactNode,
  map: Map<string, React.ReactNode>
) {
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return
    const props = child.props as {
      value?: unknown
      textValue?: string
      children?: React.ReactNode
    }
    if (child.type === SelectItem && typeof props.value === "string") {
      map.set(props.value, props.textValue ?? props.children)
      return
    }
    if (props?.children) {
      extractSelectItems(props.children, map)
    }
  })
}

function Select({
  value: controlledValue,
  defaultValue,
  onValueChange,
  open: controlledOpen,
  defaultOpen = false,
  onOpenChange,
  dir = "rtl",
  disabled = false,
  children,
}: {
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  dir?: "rtl" | "ltr"
  disabled?: boolean
  name?: string
  required?: boolean
  children?: React.ReactNode
}) {
  const [internalValue, setInternalValue] = React.useState(defaultValue)
  const [internalOpen, setInternalOpen] = React.useState(defaultOpen)
  const [dialogEl, setDialogEl] = React.useState<HTMLElement | null>(null)
  const triggerRef = React.useRef<HTMLButtonElement | null>(null)
  const listboxId = React.useId()

  const value = controlledValue !== undefined ? controlledValue : internalValue
  const open = controlledOpen !== undefined ? controlledOpen : internalOpen

  const handleOpenChange = React.useCallback(
    (next: boolean) => {
      if (next && typeof document !== "undefined") {
        setDialogEl(
          (triggerRef.current?.closest('[role="dialog"]') as HTMLElement | null) ?? null
        )
      }
      if (controlledOpen === undefined) setInternalOpen(next)
      onOpenChange?.(next)
    },
    [controlledOpen, onOpenChange]
  )

  const handleSelect = React.useCallback(
    (nextVal: string) => {
      if (controlledValue === undefined) setInternalValue(nextVal)
      onValueChange?.(nextVal)
      handleOpenChange(false)
    },
    [controlledValue, onValueChange, handleOpenChange]
  )

  const itemLabels = React.useMemo(() => {
    const map = new Map<string, React.ReactNode>()
    extractSelectItems(children, map)
    return map
  }, [children])

  const ctx = React.useMemo<SelectContextValue>(
    () => ({
      value,
      onSelect: handleSelect,
      open,
      setOpen: handleOpenChange,
      dir,
      disabled,
      triggerRef,
      dialogEl,
      listboxId,
      itemLabels,
    }),
    [value, handleSelect, open, handleOpenChange, dir, disabled, dialogEl, listboxId, itemLabels]
  )

  return (
    <SelectContext.Provider value={ctx}>
      <PopoverPrimitive.Root
        open={open}
        onOpenChange={handleOpenChange}
        modal={false}
      >
        {children}
      </PopoverPrimitive.Root>
    </SelectContext.Provider>
  )
}

export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
}
