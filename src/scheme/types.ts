export interface Pt {
  x: number
  y: number
}

export type CadEntity =
  | { id: string; kind: 'line'; layer: string; color?: number; x1: number; y1: number; x2: number; y2: number }
  | { id: string; kind: 'poly'; layer: string; color?: number; pts: Pt[]; closed: boolean }
  | { id: string; kind: 'circle'; layer: string; color?: number; cx: number; cy: number; r: number }
  | { id: string; kind: 'arc'; layer: string; color?: number; cx: number; cy: number; r: number; a1: number; a2: number }
  | { id: string; kind: 'ellipse'; layer: string; color?: number; cx: number; cy: number; mx: number; my: number; ratio: number }
  | { id: string; kind: 'text'; layer: string; color?: number; x: number; y: number; h: number; rot: number; text: string }
  | { id: string; kind: 'point'; layer: string; color?: number; x: number; y: number; name?: string; z?: number }
  /* размерная линия между (x1,y1)-(x2,y2), размерная линия на перпендикулярном отступе off */
  | { id: string; kind: 'dim'; layer: string; color?: number; x1: number; y1: number; x2: number; y2: number; off: number; h: number; label?: string }
  /* выноска: pts[0] — остриё стрелки, последняя — конец полки; текст над полкой */
  | { id: string; kind: 'leader'; layer: string; color?: number; pts: Pt[]; text: string; h: number }
  /* стрелка отклонения факт→проект с подписью */
  | { id: string; kind: 'dev'; layer: string; color?: number; ax: number; ay: number; bx: number; by: number; label: string; over: boolean; h: number }

export interface CadLayer {
  name: string
  color: number
  visible: boolean
}

export interface CadDoc {
  layers: CadLayer[]
  entities: CadEntity[]
}

export interface Stamp {
  id: string
  x: number
  y: number
  kind: 'is' // основная надпись ГОСТ Р 21.1101
  fields: {
    object?: string
    doc?: string
    sheet?: string
    date?: string
    author?: string
    checked?: string
    approved?: string
  }
}

export interface TableRow {
  id: string
  name: string
  unit: string
  qty: string
}

export interface SchemePayload {
  name: string
  fileName?: string
  dxf: string
  stamps: Stamp[]
  volumes: TableRow[]
  materials: TableRow[]
  /* привязка к объекту (раздел «Исполнительные схемы» среды объекта) */
  project_id?: string | null
}

export interface SchemeMeta {
  id: string
  name: string
  fileName?: string
  project_id?: string | null
  updated: number
  size?: number
}
