// Lucide line icons (one family, one stroke weight), addressed by short names.
import {
  ArrowUp, CalendarDays, ChartColumn, Check, ChevronLeft, ChevronRight, CircleCheck, Clock, Download, Ellipsis, FileText, Flame,
  House, Inbox, Lightbulb, ListChecks, Lock, LogOut, Map, MapPin, Megaphone, MessageCircle, Package, Plus, QrCode, RefreshCw,
  Rocket, Search, Send, Settings, ShieldCheck, Sparkles, SquarePen, Trash2, Users, Workflow, X, Building2, LayoutGrid, Hand,
} from 'lucide-react'

const ICONS = {
  home: House, edit: SquarePen, list: ListChecks, shield: ShieldCheck, megaphone: Megaphone, map: Map, bulb: Lightbulb,
  rocket: Rocket, search: Search, calendar: CalendarDays, tray: Inbox, check: Check, approve: CircleCheck, chart: ChartColumn,
  sparkles: Sparkles, flow: Workflow, gear: Settings, qr: QrCode, arrowUp: ArrowUp, plus: Plus, chat: MessageCircle, pin: MapPin,
  users: Users, clock: Clock, lock: Lock, doc: FileText, chevron: ChevronRight, back: ChevronLeft, close: X, logout: LogOut,
  more: Ellipsis, grid: LayoutGrid, package: Package, trash: Trash2, refresh: RefreshCw, download: Download, building: Building2,
  flame: Flame, send: Send, hand: Hand,
}

export default function Icon({ name, size = 18, strokeWidth = 1.9, ...rest }) {
  const C = ICONS[name] || FileText
  return <C size={size} strokeWidth={strokeWidth} aria-hidden="true" focusable="false" {...rest} />
}
