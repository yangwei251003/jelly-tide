// Some Android WebViews report a fine mouse even while delivering multi-touch.
export function touchDevice() {
  return (
    matchMedia('(pointer: coarse)').matches ||
    (navigator.maxTouchPoints > 0 &&
      (Math.min(innerWidth, innerHeight) < 900 || matchMedia('(any-pointer: coarse)').matches))
  )
}
