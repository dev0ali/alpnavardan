import * as React from "react"

const MOBILE_BREAKPOINT = 768
const QUERY = `(max-width: ${MOBILE_BREAKPOINT - 1}px)`

function subscribeMobile(callback: () => void) {
  const mql = window.matchMedia(QUERY)
  mql.addEventListener("change", callback)
  return () => mql.removeEventListener("change", callback)
}

export function useIsMobile() {
  // useSyncExternalStore — مقدار اولیه بلافاصله درست است و هیچ setState
  // داخل بدنهٔ effect اجرا نمی‌شود (react-hooks/set-state-in-effect).
  return React.useSyncExternalStore(
    subscribeMobile,
    () => window.matchMedia(QUERY).matches,
    () => false // SSR snapshot
  )
}
