// Iconos de línea (lucide-react): se ven iguales en todos los móviles, a diferencia de los emojis
import { House, ClipboardList, CircleHelp, User, ShieldCheck, Droplets, Zap, BrickWall, Hammer, PaintRoller, Wrench, ShowerHead, Siren, ChevronLeft } from 'lucide-react'

const CAT = { fontaneria: Droplets, electricidad: Zap, albanileria: BrickWall, carpinteria: Hammer, pintura: PaintRoller, manitas: Wrench, banera_ducha: ShowerHead }
export const CatIcon = ({ id, size = 26 }) => {
  const I = CAT[id] || Wrench
  return <I size={size} strokeWidth={1.8} aria-hidden="true" className={'cat-ic c-' + id} />
}
export { House, ClipboardList, CircleHelp, User, ShieldCheck, Siren, ChevronLeft }
