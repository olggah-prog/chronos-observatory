import { useEffect, useRef, useState } from 'react'

const HOME = '/cosmogram'

/**
 * For a window over the cosmogram with an address of its own, so that the browser's Back closes it and the same chart is still there.
 * The hall of ancient skies, which has rooms, has useHall() for that.
 */
export function useAddress(address) {
  const isHere = () => window.location.pathname === address
  const [isOpen, setIsOpen] = useState(isHere)
  const leaving = useRef(false)

  useEffect(() => {
    const arrive = () => {
      leaving.current = false
      setIsOpen(isHere())
    }
    window.addEventListener('popstate', arrive)
    return () => window.removeEventListener('popstate', arrive)
  }, [])

  return {
    isOpen,
    enter: () => {
      window.history.pushState({ opened: address }, '', address + window.location.search)
      setIsOpen(true)
    },
    leave: () => {
      if (!isHere() || leaving.current) return
      if (window.history.state?.opened === address) {
        leaving.current = true
        window.history.back()
      } else {
        window.history.replaceState(null, '', HOME + window.location.search)
        setIsOpen(false)
      }
    },
  }
}
