import React from 'react'

const icon = (children) => function Icon({ size = 24, strokeWidth = 2, ...props }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>{children}</svg>
}

export const ArrowDownRight = icon(<><path d="M7 7 17 17"/><path d="M8 17h9V8"/></>)
export const ArrowLeft = icon(<><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></>)
export const ArrowRight = icon(<><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></>)
export const CalendarDays = icon(<><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01"/></>)
export const Camera = icon(<><path d="M14 4h-4l-2 3H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2-3Z"/><circle cx="12" cy="13" r="3"/></>)
export const Check = icon(<path d="m5 12 4 4L19 6"/>)
export const ChevronDown = icon(<path d="m6 9 6 6 6-6"/>)
export const CircleUserRound = icon(<><circle cx="12" cy="12" r="10"/><circle cx="12" cy="9" r="3"/><path d="M6.5 19a6 6 0 0 1 11 0"/></>)
export const Compass = icon(<><circle cx="12" cy="12" r="10"/><path d="m16.2 7.8-2.1 6.3-6.3 2.1 2.1-6.3 6.3-2.1Z"/></>)
export const Heart = icon(<path d="M20.8 8.6c0 4.2-8.8 10-8.8 10s-8.8-5.8-8.8-10a4.8 4.8 0 0 1 8.8-2.5 4.8 4.8 0 0 1 8.8 2.5Z"/>)
export const MapPin = icon(<><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>)
export const Menu = icon(<><path d="M4 6h16M4 12h16M4 18h16"/></>)
export const Pencil = icon(<><path d="m15 5 4 4M4 20l4-.8L19 8a2.8 2.8 0 0 0-4-4L4 15v5Z"/></>)
export const Plus = icon(<><path d="M12 5v14M5 12h14"/></>)
export const Search = icon(<><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5"/></>)
export const ShieldCheck = icon(<><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/></>)
export const Sparkles = icon(<><path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-2-5.8L4 11l6-2.2L12 3Z"/><path d="m19 14 1.2 2.8L23 18l-2.8 1.1L19 22l-1.1-2.9L15 18l2.9-1.2L19 14ZM5 2l.8 2.2L8 5l-2.2.8L5 8l-.8-2.2L2 5l2.2-.8L5 2Z"/></>)
export const Ticket = icon(<><path d="M2 9a3 3 0 0 0 0 6v4h20v-4a3 3 0 0 1 0-6V5H2v4Z"/><path d="M13 5v2M13 11v2M13 17v2"/></>)
export const Users = icon(<><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.9M16 3.2a4 4 0 0 1 0 7.6"/></>)
export const X = icon(<><path d="m18 6-12 12M6 6l12 12"/></>)
