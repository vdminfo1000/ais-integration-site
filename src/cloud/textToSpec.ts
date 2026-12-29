/* Разбор русскоязычного описания застройки в параметры генерации.
   «две башни 17-25 эт, секция 60х14 9-12 эт, школа на 550, общий двор»
   → Spec[] + Partial<Params>. Работает офлайн, без внешних API. */

import type { Params, Spec } from './GenPlan'

export interface ParsedText {
  specs: Partial<Spec>[]
  params: Partial<Params>
  /* фрагменты, которые не удалось распознать */
  unparsed: string[]
}

const NUM_WORDS: Record<string, number> = {
  одна: 1,
  одну: 1,
  один: 1,
  одно: 1,
  две: 2,
  два: 2,
  двух: 2,
  пара: 2,
  три: 3,
  трёх: 3,
  трех: 3,
  четыре: 4,
  четырёх: 4,
  четырех: 4,
  пять: 5,
  пяти: 5,
  шесть: 6,
  шести: 6,
  семь: 7,
  семи: 7,
  восемь: 8,
  восьми: 8,
  девять: 9,
  девяти: 9,
  десять: 10,
}

const KIND: [RegExp, Spec['type']][] = [
  [/школ|лицей|гимнази/, 'school'],
  [/детсад|детск|садик|ясл/, 'kinder'],
  [/офис|бц|бизнес|делово/, 'office'],
  [/жил|корпус|секци|плита|башн|точк|стилобат|подиум|дом|квартал/, 'house'],
]

const OBJ_WORDS =
  /школ|лице|гимнази|детсад|детск|садик|ясл|офис|бц\b|бизнес|делово|жил|корпус|секци|плита|башн|точк|стилобат|подиум|дом/

const num = (s: string): number | null => {
  const t = s.trim()
  if (/^\d+$/.test(t)) return parseInt(t, 10)
  return NUM_WORDS[t] ?? null
}

/* извлекает количество из начала фразы: «3 башни», «две секции», «по 4» */
const takeQty = (c: string): number | null => {
  const m = c.match(/^(?:по\s+)?(\d+|[а-яё]+)\s/)
  return m ? num(m[1]) : null
}

/* этажность: «17-25 эт», «этажей 9-12», «этажность 9-17», «9 этажей», «12-эт» */
const takeFloors = (c: string): [number, number] | null => {
  let m = c.match(/(?:этаж[а-яё]*|эт\.?)\s*(\d+)\s*[-–—]\s*(\d+)/)
  if (m) return [Math.min(+m[1], +m[2]), Math.max(+m[1], +m[2])]
  m = c.match(/(\d+)\s*[-–—]\s*(\d+)\s*(?:этаж|эт)/)
  if (m) return [Math.min(+m[1], +m[2]), Math.max(+m[1], +m[2])]
  m = c.match(/(\d+)\s*(?:этаж[а-яё]*|эт)/)
  if (m) return [+m[1], +m[1]]
  return null
}

/* габариты: «60х14», «60×14», «60 на 14», «60*14» */
const takeDims = (c: string): [number, number] | null => {
  let m = c.match(/(\d+)\s*[хx×*]\s*(\d+)/)
  if (m) return [+m[1], +m[2]]
  m = c.match(/(\d+)\s*на\s*(\d+)\s*м/)
  if (m) return [+m[1], +m[2]]
  return null
}

function parseClause(clause: string, r: ParsedText): boolean {
  const c = clause.trim().replace(/\s+/g, ' ')
  if (!c) return true

  /* двор */
  if (/(общ|един)[а-яё]*\s+(двор|парк|квартал)|двор-квартал|квартал-двор/.test(c)) {
    r.params.yard = 'shared'
    return true
  }
  if (/раздельн/.test(c)) {
    r.params.yard = 'split'
    return true
  }

  /* отступы и разрывы */
  let m = c.match(/отступ[а-яё]*\s*(?:от\s*границ)?\s*(\d+)/)
  if (m) {
    r.params.setback = +m[1]
    return true
  }
  m = c.match(/(?:разрыв|дистанц|дистанция|между\s+здани[а-яё]*)\s*(\d+)?/)
  if (m && (m[1] || /разрыв|дистанц/.test(c))) {
    r.params.dist = +(m[1] ?? 25)
    return true
  }

  /* объект */
  const kind = KIND.find(([re]) => re.test(c))
  if (!kind) return false
  const s: Partial<Spec> = { type: kind[1] }

  const qty = takeQty(c)
  if (qty) s.qty = qty

  if (kind[1] === 'school' || kind[1] === 'kinder') {
    /* «школа на 550» — вместимость; этажность тоже читаем */
    m = c.match(/на\s*(\d+)\s*(?:учен|мест|дет|чел|воспитанник|ребят)?/)
    if (m) s.capacity = +m[1]
    const fl = takeFloors(c)
    if (fl) {
      s.fmin = fl[0]
      s.fmax = fl[0]
    }
    r.specs.push(s)
    return true
  }

  /* форма: стилобат с башнями / башня / секция */
  if (/(стилобат|подиум)/.test(c)) {
    s.form = 'podium'
    m = c.match(/(\d+)\s*(?:башн|точк)/)
    if (m) s.towers = +m[1]
    else if (qty && qty > 1) s.towers = qty
    m = c.match(/(?:стилобат|подиум)[а-яё]*\s*(?:этажностью\s*)?(\d+)\s*эт/)
    if (m) s.podiumF = +m[1]
    /* этажность башен — «башни 17-25 эт» */
    const fl = takeFloors(
      c.replace(/(?:стилобат|подиум)[а-яё]*\s*(?:этажностью\s*)?\d+\s*эт[а-яё]*/g, ''),
    )
    if (fl) {
      s.fmin = fl[0]
      s.fmax = fl[1]
    }
    const dm = takeDims(c)
    if (dm) {
      s.w = dm[0]
      s.h = dm[1]
    }
    s.qty = 1
    /* «стилобат 80х45» отдельной фразой после башен — дописываем в него */
    const last = r.specs[r.specs.length - 1]
    if (
      last?.form === 'podium' &&
      last.w === undefined &&
      /^\s*(?:стилобат|подиум)/.test(c) &&
      !/башн|точк/.test(c)
    ) {
      if (dm) {
        last.w = dm[0]
        last.h = dm[1]
      }
      if (s.podiumF) last.podiumF = s.podiumF
      return true
    }
  } else if (/башн|точк/.test(c)) {
    s.form = 'tower'
    const dm = takeDims(c)
    if (dm) {
      s.w = dm[0]
      s.h = dm[1]
    }
    const fl = takeFloors(c)
    if (fl) {
      s.fmin = fl[0]
      s.fmax = fl[1]
    }
  } else {
    s.form = 'section'
    const dm = takeDims(c)
    if (dm) {
      s.w = dm[0]
      s.h = dm[1]
    }
    const fl = takeFloors(c)
    if (fl) {
      s.fmin = fl[0]
      s.fmax = fl[1]
    }
  }
  r.specs.push(s)
  return true
}

export function parseSpecText(text: string): ParsedText {
  const r: ParsedText = { specs: [], params: {}, unparsed: [] }
  const low = text.toLowerCase().replace(/ё/g, 'е')
  /* фразы: по запятым/точкам/переводам; «и» — только если обе части про объекты */
  const rough = low.split(/[,;\n]+/).flatMap((part) => {
    const halves = part.split(/\s+и\s+/)
    if (halves.length > 1 && halves.every((h) => OBJ_WORDS.test(h))) return halves
    return [part]
  })
  for (const c of rough) if (!parseClause(c, r)) r.unparsed.push(c.trim())
  return r
}
