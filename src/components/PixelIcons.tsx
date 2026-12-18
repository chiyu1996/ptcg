import type { SVGProps } from 'react'

type PixelIconProps = SVGProps<SVGSVGElement> & { size?: number | string; strokeWidth?: number | string }

/** Every icon is drawn on the same 16px grid as the game's UI, never by a smoothing filter. */
function icon(path: string) {
  return function PixelIcon({ size = 20, strokeWidth: _strokeWidth, ...props }: PixelIconProps) {
    return <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true" {...props}><path d={path} fillRule="evenodd"/></svg>
  }
}
export const Calendar = icon('M1 2h3V0h2v2h4V0h2v2h3v13H1zM3 6v7h10V6zM4 7h2v2H4zM7 7h2v2H7zM10 7h2v2h-2zM4 10h2v2H4zM7 10h2v2H7z')
export const ArrowRight = icon('M8 2h2v2h2v2h2v4h-2v2h-2v2H8v-4H1V6h7V2z')
export const ArrowLeft = icon('M8 2H6v2H4v2H2v4h2v2h2v2h2v-4h7V6H8V2z')
export const ArrowUp = icon('M6 1h4v2h2v2h2v2h-4v8H6V7H2V5h2V3h2V1z')
export const ArrowDown = icon('M6 15h4v-2h2v-2h2V9h-4V1H6v8H2v2h2v2h2v2z')
export const ArrowUpRight = icon('M5 2h9v9h-2V6h-2v2H8v2H6v2H4v2H2v-2h2v-2h2V8h2V6h2V4H5V2z')
export const ChevronRight = icon('M4 2h3v2h2v2h2v4H9v2H7v2H4v-3h2V9h2V7H6V5H4V2z')
export const ChevronLeft = icon('M12 2H9v2H7v2H5v4h2v2h2v2h3v-3h-2V9H8V7h2V5h2V2z')
export const ChevronDown = icon('M1 4h3v2h2v2h4V6h2V4h3v4h-2v2h-2v2H5v-2H3V8H1V4z')
export const Check = icon('M12 2h3v3h-2v2h-2v2H9v2H7v2H4v-2H2V9H0V6h3v2h2v2h1V8h2V6h2V4h2V2z')
export const X = icon('M2 1h2v2h2v2h4V3h2V1h2v3h-2v2h-2v4h2v2h2v3h-2v-2h-2v-2H6v2H4v2H2v-3h2v-2h2V6H4V4H2V1z')
export const Plus = icon('M6 1h4v5h5v4h-5v5H6v-5H1V6h5V1z')
export const Trash2 = icon('M5 0h6v2h4v2H1V2h4V0zM3 5h10v10H3V5zm2 2v6h2V7H5zm4 0v6h2V7H9z')
export const Pause = icon('M3 2h4v12H3V2zm6 0h4v12H9V2z')
export const Play = icon('M3 1h3v2h3v2h3v2h2v2h-2v2H9v2H6v2H3V1z')
export const FastForward = icon('M1 2h2v2h2v2h2v4H5v2H3v2H1V2zm7 0h2v2h2v2h2v4h-2v2h-2v2H8V2z')
export const Heart = icon('M2 2h4v2h4V2h4v2h2v6h-2v2h-2v2h-2v2H6v-2H4v-2H2v-2H0V4h2V2z')
export const Sparkles = icon('M7 0h2v4h2v2h4v2h-4v2H9v4H7v-4H5V8H1V6h4V4h2V0zM1 12h2v2h2v2H3v-2H1v-2zm12-2h2v2h1v2h-2v-2h-1v-2z')
export const Sun = icon('M7 0h2v2H7V0zm0 14h2v2H7v-2zM0 7h2v2H0V7zm14 0h2v2h-2V7zM2 2h2v2H2V2zm10 10h2v2h-2v-2zm0-10h2v2h-2V2zM2 12h2v2H2v-2zM5 4h6v1h1v6h-1v1H5v-1H4V5h1V4z')
export const Coins = icon('M4 1h8v1h2v2h1v8h-1v2h-2v1H4v-1H2v-2H1V4h1V2h2V1zm1 2v1H3v8h2v1h6v-1h2V4h-2V3H5zm2 1h2v2h2v2H8v1h3v2H9v1H7v-1H5V9h2V8H5V5h2V4z')
export const Wallet = icon('M2 2h11v2H3v1h11v2h2v6h-2v2H1V4h1V2zm1 5v6h10v-2H9V8h4V7H3zm8 2v1h3V9h-3z')
export const Banknote = icon('M0 3h16v10H0V3zm2 2v6h12V5H2zm5 0h2v1h2v4H9v1H7v-1H5V6h2V5z')
export const CircleDollarSign = Coins
export const MessageCircle = icon('M2 1h12v2h2v8h-2v2H7v2H3v-2H2v-2H0V3h2V1zm1 2v1H2v6h2v2h2v-1h7v-1h1V4h-1V3H3zm1 3h8v2H4V6z')
export const BookOpen = icon('M1 2h5v1h4V2h5v12h-5v1H6v-1H1V2zm2 2v8h3v1h1V5H6V4H3zm7 0v1H9v8h1v-1h3V4h-3z')
export const LibraryBig = icon('M1 1h3v14H1V1zm5 2h3v12H6V3zm4-1h3v3h1v5h1v5h-3v-5h-1V5h-1V2z')
export const Package = icon('M1 3h14v12H1V3zm2 2v8h10V5H9v4H7V5H3zM3 0h10v2H3V0z')
export const PackageOpen = icon('M0 3h5V1h6v2h5v4h-2v8H2V7H0V3zm2 2v1h3V5H2zm9 0v1h3V5h-3zM4 8v5h8V8H9v2H7V8H4z')
export const PackageCheck = icon('M1 1h10v2H3v10h4v2H1V1zm4 2h4v5H5V3zm8 5h3v2h-2v2h-2v2H9v-2H7v-2h3v1h1v-1h2V8z')
export const ShoppingBag = icon('M5 0h6v2h2v3h2v10H1V5h2V2h2V0zm0 3v2h6V3H5zM3 7v6h10V7h-2v2H9V7H7v2H5V7H3z')
export const Gift = icon('M2 1h4v1h4V1h4v4h2v4h-1v6H1V9H0V5h2V1zm2 2v2h3V4H6V3H4zm6 0v1H9v1h3V3h-2zM2 7v1h5V7H2zm7 0v1h5V7H9zm-6 3v3h4v-3H3zm6 0v3h4v-3H9z')
export const Eye = icon('M5 2h6v2h2v2h2v4h-2v2h-2v2H5v-2H3v-2H1V6h2V4h2V2zm1 2v1H4v2H3v2h1v2h2v1h4v-1h2V9h1V7h-1V5h-2V4H6zm0 2h4v4H6V6z')
export const Search = icon('M3 0h7v1h2v2h1v7h-1v1h1v1h1v1h1v1h1v2h-3v-2h-2v-2h-1v1H3v-1H1v-2H0V3h1V1h2V0zm1 2v1H2v7h2v1h5v-1h2V3H9V2H4z')
export const ZoomIn = icon('M3 0h7v1h2v2h1v7h-1v1h1v1h1v1h1v1h1v2h-3v-2h-2v-2h-1v1H3v-1H1v-2H0V3h1V1h2V0zm1 2v1H2v7h2v1h5v-1h2V3H9V2H4zm2 1h2v2h2v2H8v2H6V7H4V5h2V3z')
export const ScanSearch = icon('M0 0h5v2H2v3H0V0zm11 0h5v5h-2V2h-3V0zM0 11h2v3h3v2H0v-5zm14 0h2v5h-5v-2h3v-3zM5 4h5v1h1v5h-1v1h1v1h1v1h-2v-1H9v-1H5v-1H4V5h1V4zm1 2v3h3V6H6z')
export const Crosshair = icon('M7 0h2v3h3v1h1v3h3v2h-3v3h-1v1H9v3H7v-3H4v-1H3V9H0V7h3V4h1V3h3V0zM5 5v6h6V5H5zm2 2h2v2H7V7z')
export const Settings2 = icon('M0 3h4V1h4v2h8v2H8v2H4V5H0V3zm6 0v2H5V3h1zM0 11h9V9h4v2h3v2h-3v2H9v-2H0v-2zm11 0v2h-1v-2h1z')
export const SlidersHorizontal = Settings2
export const UserRound = icon('M5 1h6v2h1v5h-1v2H5V8H4V3h1V1zm1 2v4h4V3H6zm-2 8h8v1h2v3H2v-3h2v-1z')
export const Users = icon('M2 1h5v1h1v5H7v1H2V7H1V2h1V1zm7 1h4v1h1v4h-1v2H9V7h2V4H9V2zM1 10h7v1h1v4H0v-4h1v-1zm10 1h3v1h2v3h-5v-4z')
export const UsersRound = Users
export const Handshake = icon('M0 4h3v7H0V4zm13 0h3v7h-3V4zM4 3h3v2H5v2h3V5h3v1h1v5h-1v2H9v1H6v-2H4V9H3V6h1V3zM6 8v2h2v2h2v-2H9V8H6z')
export const Hand = icon('M6 0h2v6h1V2h2v5h1V4h2v7h-1v3h-2v2H5v-2H3v-2H1V7h2v2h2V2h1V0z')
export const Coffee = icon('M1 4h11v1h3v2h1v4h-2v1h-2v2H3v-2H1V4zm2 2v5h7V6H3zm9 1v3h1V9h1V7h-2zM2 15h11v1H2v-1zM4 0h2v3H4V0zm4 0h2v3H8V0z')
export const Gavel = icon('M5 0h5v2h2v3h-2v2H8v2H6V7H4V5H2V2h3V0zm3 7h2v2h2v2h2v3h-3v-2H9v-2H7V8h1V7zM0 12h7v2h1v2H0v-4z')
export const Wrench = icon('M2 0h3v4h4V0h3v2h2v6h-2v2h-2v2H8v2H6v2H1v-5h2V9h2V8H2V6H0V2h2V0zm1 12v2h2v-2H3z')
export const BadgeCheck = icon('M5 0h6v2h3v3h2v6h-2v3h-3v2H5v-2H2v-3H0V5h2V2h3V0zm5 4v2H8v2H6V6H4v4h2v2h2v-2h2V8h2V4h-2z')
export const ShieldCheck = BadgeCheck
export const ShieldAlert = icon('M1 1h4V0h6v1h4v9h-2v2h-2v2H9v2H7v-2H5v-2H3v-2H1V1zm6 2v6h2V3H7zm0 8v2h2v-2H7z')
export const LockKeyhole = icon('M5 0h6v2h2v4h2v10H1V6h2V2h2V0zm0 3v3h6V3H5zm2 6v4h2V9H7z')
export const Info = icon('M3 0h10v1h2v2h1v10h-1v2h-2v1H3v-1H1v-2H0V3h1V1h2V0zm4 2v2h2V2H7zm-1 4v2h1v4H6v2h4v-2H9V6H6z')
export const AlertCircle = ShieldAlert
export const BadgeHelp = icon('M3 0h10v1h2v2h1v10h-1v2h-2v1H3v-1H1v-2H0V3h1V1h2V0zm2 3v3h2V5h3v2H8v2H7v2h2V9h2V8h1V4h-2V3H5zm2 10v2h2v-2H7z')
export const ReceiptText = icon('M2 0h12v16h-2v-2h-2v2H6v-2H4v2H2V0zm2 2v2h8V2H4zm0 4v2h8V6H4zm0 4v2h5v-2H4z')
export const ScrollText = ReceiptText
export const Store = icon('M2 1h12v2H2V1zM1 4h14v3h1v2h-2v6H2V9H0V7h1V4zm3 5v4h3V9H4zm5 0v4h3V9H9z')
export const Download = icon('M6 0h4v6h4v2h-2v2h-2v2H6v-2H4V8H2V6h4V0zM0 12h2v2h12v-2h2v4H0v-4z')
export const RefreshCw = icon('M4 0h7v2h2v2h1V1h2v7H9V6h3V4h-2V2H5v1H3v3H1V3h1V1h2V0zm-4 8h7v2H4v2h2v2h5v-1h2v-3h2v3h-1v2h-2v1H5v-2H3v-2H2v3H0V8z')
export const RotateCcw = RefreshCw
export const LoaderCircle = RefreshCw
export const FlipHorizontal2 = icon('M7 0h2v16H7V0zM0 3h5v10H0V3zm2 2v6h1V5H2zm9-2h5v10h-5V3zm2 2v6h1V5h-1z')
export const Clock3 = icon('M3 0h10v1h2v2h1v10h-1v2h-2v1H3v-1H1v-2H0V3h1V1h2V0zm1 2v1H2v10h2v1h8v-1h2V3h-2V2H4zm3 1h2v5h4v2H7V3z')
export const TrendingUp = icon('M0 12h2v-2h2V8h2v2h2v2h2v-2h2V8h2V6h-4V4h6v6h-2V8h-1v3h-2v3H7v-2H5v-2H4v2H2v2H0v-2z')
export const Grid2X2 = icon('M0 0h7v7H0V0zm9 0h7v7H9V0zM0 9h7v7H0V9zm9 0h7v7H9V9z')
export const RectangleHorizontal = icon('M0 2h16v12H0V2zm2 2v8h12V4H2z')
export const Layers3 = icon('M6 0h4v2h4v2h2v2h-4v2H4V6H0V4h2V2h4V0zM0 8h4v2h8V8h4v2h-4v2H4v-2H0V8zm0 4h4v2h8v-2h4v2h-4v2H4v-2H0v-2z')
export const Box = Package
export const Footprints = icon('M3 0h3v2h1v5H6v2H2V7H1V2h2V0zm-1 11h4v4H2v-4zm8-7h3v2h1v5h-1v2H9v-2H8V6h2V4zm-1 11h4v1H9v-1z')
export const DoorOpen = icon('M4 0h9v14h3v2H0v-2h2V2h2V0zm2 2v12h5V2H6zm1 5h2v2H7V7z')
export const ImageOff = icon('M0 0h2v2h2v2h2v2h2v2h2v2h2v2h2v2h2v2h-3v-2h-2v-2H9v-2H7V8H5V6H3V4H1V2H0V0zm6 1h9v10h-2V3H6V1zM1 6h2v7h6v2H1V6z')
