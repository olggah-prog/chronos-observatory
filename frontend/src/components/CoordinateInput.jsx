import { useEffect, useRef } from 'react'
import { t } from '../i18n'

// The number as the server takes it, or '' when it is not one. A decimal comma is as good as a point.
export function parseCoordinate(text) {
  const number = text.trim().replace(',', '.').replace('−', '-')
  return /^[+-]?\d+(\.\d*)?$/.test(number) ? String(Number(number)) : ''
}

/** Plain text: a browser's number field drops a comma or a point in some languages. */
export default function CoordinateInput({ value, onChange, limit, ...rest }) {
  const input = useRef(null)
  useEffect(() => {
    const number = parseCoordinate(value)
    const right = number && Math.abs(number) <= limit
    input.current.setCustomValidity(!value || right ? '' : t`Enter a number from -${limit} to ${limit}.`)
  }, [value, limit])
  return <input ref={input} required type="text" dir="ltr" autoComplete="off" value={value} onChange={e=>onChange(e.target.value)} {...rest}/>
}
