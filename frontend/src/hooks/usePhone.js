import { useEffect, useState } from 'react'

const PHONE = '(max-width: 639px)' // narrower than `sm`

/** Whether the page is as narrow as on a phone. There the menus are behind the buttons at the bottom, see PhoneTabs. */
export function usePhone() {
  const [phone, setPhone] = useState(() => window.matchMedia(PHONE).matches)
  useEffect(() => {
    const query = window.matchMedia(PHONE)
    const change = () => setPhone(query.matches)
    query.addEventListener('change', change)
    return () => query.removeEventListener('change', change)
  }, [])
  return phone
}
