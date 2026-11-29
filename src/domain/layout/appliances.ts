import type { Appliance, ApplianceKind, Layout } from '../types'

/** Sıra: base alt (tezgah altı), upper üst (asma), tall boy, counter tezgah üstü. */
export type Tier = 'base' | 'upper' | 'tall' | 'counter'

export interface ApplianceSpec {
  label: string
  width: number
  depth: number
  height: number
  tier: Tier
  /** Üstünden tezgah geçer mi (bulaşık/çamaşır makinesi) */
  underCounter: boolean
  color: string
  elevation(l: Layout): number
}

const onFloor = () => 0
/** Tezgah üstü: 820 mm'lik alt dolap + tezgah kalınlığı (gerçek tezgah varsa çizimde ona oturur). */
const onCounter = (l: Layout) => 820 + l.countertop.thickness

export const APPLIANCES: Record<ApplianceKind, ApplianceSpec> = {
  fridge: { label: 'Buzdolabı', width: 600, depth: 650, height: 1850, tier: 'tall', underCounter: false, color: '#dfe2e4', elevation: onFloor },
  dishwasher: { label: 'Bulaşık makinesi', width: 600, depth: 570, height: 820, tier: 'base', underCounter: true, color: '#d3d7da', elevation: onFloor },
  washer: { label: 'Çamaşır makinesi', width: 600, depth: 580, height: 820, tier: 'base', underCounter: true, color: '#eceeef', elevation: onFloor },
  cooker: { label: 'Solo fırın (ocaklı)', width: 600, depth: 600, height: 850, tier: 'base', underCounter: false, color: '#cfd3d6', elevation: onFloor },
  cooktop: { label: 'Ankastre ocak', width: 580, depth: 600, height: 10, tier: 'counter', underCounter: false, color: '#1d1f21', elevation: onCounter },
  sink: { label: 'Eviye', width: 800, depth: 600, height: 10, tier: 'counter', underCounter: false, color: '#b9bec2', elevation: onCounter },
  hood: { label: 'Davlumbaz', width: 600, depth: 500, height: 400, tier: 'upper', underCounter: false, color: '#c4c9cd', elevation: (l) => l.wallCabinetElevation + 100 },
}

export const APPLIANCE_KINDS = Object.keys(APPLIANCES) as ApplianceKind[]

export function newAppliance(kind: ApplianceKind, layout: Layout, at: { x: number; y: number; rotation: number }, id: string = crypto.randomUUID()): Appliance {
  const s = APPLIANCES[kind]
  return { id, kind, ...at, elevation: s.elevation(layout), width: s.width, depth: s.depth, height: s.height }
}

/** Tezgah üstü cihazların plan çiziminde ve 3B'de kapladığı iç alan (arkadan/önden pay). */
export const COUNTER_INSET = { back: 50, front: 40 }
