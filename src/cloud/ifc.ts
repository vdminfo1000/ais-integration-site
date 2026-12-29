/* Генератор IFC2X3 (STEP-файл) — BIM-модель генплана для смежников.
   Открывается в Revit, Renga, ArchiCAD, BIMvision, Solibri.
   Модель: IfcProject → IfcSite (контур участка) → IfcBuilding (корпус)
   → IfcBuildingStorey → IfcBuildingElementProxy (объёмы застройки,
   территории, благоустройство). Единицы — метры, план XY, высота Z. */

export type IfcPt = [number, number]

export interface IfcBld {
  x: number
  y: number
  w: number
  h: number
  f: number
  t: string
  kids?: IfcBld[]
  zones?: { x: number; y: number; w: number; h: number }[]
  terr?: IfcPt[][]
}

export interface IfcLand {
  t: string
  x: number
  y: number
  w: number
  h: number
}

const GUID_CHARS =
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$'

/* IFC GlobalId — 22 символа base64, первый всегда 0-3 */
const guid = () => {
  const a = new Uint8Array(22)
  crypto.getRandomValues(a)
  return Array.from(a, (b, i) => GUID_CHARS[i === 0 ? b & 3 : b & 63]).join('')
}

/* STEP-строки ASCII; кириллицу кодируем \X2\UTF-16BE\X0\ */
const esc = (s: string) =>
  /[^\x00-\x7f]/.test(s)
    ? `\\X2\\${[...s].map((c) => c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')).join('')}\\X0\\`
    : s

const TYPE_NAME: Record<string, string> = {
  slab: 'Жилой дом — секция',
  tower: 'Жилой дом — башня',
  office: 'Офисное здание',
  school: 'Школа',
  kinder: 'Детский сад',
  podium: 'Стилобат',
}

const LAND_NAME: Record<string, string> = {
  lawn: 'Озеленение',
  path: 'Пешеходная дорожка',
  drive: 'Проезд',
  parking: 'Парковка',
  play: 'Детская площадка',
  sport: 'Спортивная площадка',
  water: 'Водоём',
}

export function genplanIfc(
  bld: IfcBld[],
  poly?: IfcPt[],
  court?: { x: number; y: number; w: number; h: number },
  land?: IfcLand[],
): string {
  let n = 0
  const L: string[] = []
  const add = (s: string) => {
    L.push(`#${++n}=${s};`)
    return `#${n}`
  }
  /* REAL в STEP обязан иметь десятичную точку: 36. а не 36 */
  const f = (v: number) => {
    const x = Number(v.toFixed(4))
    return Number.isInteger(x) ? `${x}.` : `${x}`
  }
  const cp = (x: number, y: number, z = 0) =>
    add(`IFCCARTESIANPOINT((${f(x)},${f(y)},${f(z)}))`)

  /* === общие сущности === */
  const person = add(`IFCPERSON($,$,'AIS',$,$,$,$,$)`)
  const org = add(`IFCORGANIZATION($,'AIS','${esc('Структура Диджитал')}',$,$)`)
  const pao = add(`IFCPERSONANDORGANIZATION(${person},${org},$)`)
  const app = add(`IFCAPPLICATION(${org},'1.0','GenPlan','genplan')`)
  const oh = add(
    `IFCOWNERHISTORY(${pao},${app},$,.ADDED.,$,$,$,${Math.floor(Date.now() / 1000)})`,
  )
  const uLen = add(`IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.)`)
  const uArea = add(`IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.)`)
  const uVol = add(`IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.)`)
  const uRad = add(`IFCSIUNIT(*,.PLANEANGLEUNIT.,$,.RADIAN.)`)
  const degExp = add(`IFCDIMENSIONALEXPONENTS(0,0,0,0,0,0,0)`)
  const degMeas = add(`IFCMEASUREWITHUNIT(IFCPLANEANGLEMEASURE(0.017453292519943295),${uRad})`)
  const uDeg = add(`IFCCONVERSIONBASEDUNIT(${degExp},.PLANEANGLEUNIT.,'DEGREE',${degMeas})`)
  const units = add(`IFCUNITASSIGNMENT((${uLen},${uArea},${uVol},${uDeg}))`)
  const origin = cp(0, 0, 0)
  const ax3 = add(`IFCAXIS2PLACEMENT3D(${origin},$,$)`)
  const ctx = add(`IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,${ax3},$)`)
  const bodyCtx = add(
    `IFCGEOMETRICREPRESENTATIONSUBCONTEXT('Body','Model',*,*,*,*,${ctx},$,.MODEL_VIEW.,$)`,
  )
  const footCtx = add(
    `IFCGEOMETRICREPRESENTATIONSUBCONTEXT('FootPrint','Model',*,*,*,*,${ctx},$,.MODEL_VIEW.,$)`,
  )
  const dirZ = add(`IFCDIRECTION((0.,0.,1.))`)
  const proj = add(
    `IFCPROJECT('${guid()}',${oh},'${esc('Генплан')}',$,$,$,$,(${ctx}),${units})`,
  )

  const placement = (x: number, y: number, z: number, parent?: string) => {
    const p = cp(x, y, z)
    const a = add(`IFCAXIS2PLACEMENT3D(${p},$,$)`)
    return add(`IFCLOCALPLACEMENT(${parent ?? '$'},${a})`)
  }

  /* прямоугольное тело (w×d на высоту h) в точке (x,y,z) */
  const rectSolid = (x: number, y: number, z: number, w: number, d: number, h: number) => {
    const c2 = add(`IFCCARTESIANPOINT((${f(w / 2)},${f(d / 2)}))`)
    const pl2 = add(`IFCAXIS2PLACEMENT2D(${c2},$)`)
    const prof = add(`IFCRECTANGLEPROFILEDEF(.AREA.,'rect',${pl2},${f(w)},${f(d)})`)
    const p3 = cp(x, y, z)
    const pl3 = add(`IFCAXIS2PLACEMENT3D(${p3},$,$)`)
    return add(`IFCEXTRUDEDAREASOLID(${prof},${pl3},${dirZ},${f(h)})`)
  }

  /* тело произвольного профиля по абсолютным точкам */
  const polySolid = (pts: IfcPt[], z: number, h: number) => {
    const refs = [...pts, pts[0]].map(([x, y]) => cp(x, y)).join(',')
    const pl = add(`IFCPOLYLINE((${refs}))`)
    const prof = add(`IFCARBITRARYCLOSEDPROFILEDEF(.AREA.,$,${pl})`)
    const p3 = cp(0, 0, z)
    const pl3 = add(`IFCAXIS2PLACEMENT3D(${p3},$,$)`)
    return add(`IFCEXTRUDEDAREASOLID(${prof},${pl3},${dirZ},${f(h)})`)
  }

  const shape = (solid: string) => {
    const rep = add(`IFCSHAPEREPRESENTATION(${bodyCtx},'Body','SweptSolid',(${solid}))`)
    return add(`IFCPRODUCTDEFINITIONSHAPE($,$,(${rep}))`)
  }

  /* === участок === */
  const sitePl = placement(0, 0, 0)
  let siteRep = '$'
  if (poly && poly.length >= 3) {
    const refs = [...poly, poly[0]].map(([x, y]) => cp(x, y)).join(',')
    const pl = add(`IFCPOLYLINE((${refs}))`)
    const gcs = add(`IFCGEOMETRICCURVESET((${pl}))`)
    const rep = add(
      `IFCSHAPEREPRESENTATION(${footCtx},'FootPrint','GeometricCurveSet',(${gcs}))`,
    )
    siteRep = add(`IFCPRODUCTDEFINITIONSHAPE($,$,(${rep}))`)
  }
  const site = add(
    `IFCSITE('${guid()}',${oh},'${esc('Участок')}',$,$,${sitePl},${siteRep},$,.ELEMENT.,$,$,$,$,$)`,
  )
  add(`IFCRELAGGREGATES('${guid()}',${oh},$,$,${proj},(${site}))`)

  const buildings: string[] = []

  const element = (
    name: string,
    typ: string,
    solid: string,
    storeyPl: string,
    related: string[],
  ) => {
    const pl = placement(0, 0, 0, storeyPl)
    const el = add(
      `IFCBUILDINGELEMENTPROXY('${guid()}',${oh},'${esc(name)}',$,'${esc(typ)}',${pl},${shape(solid)},$,$)`,
    )
    related.push(el)
  }

  bld.forEach((b, bi) => {
    const bname = `${TYPE_NAME[b.t] ?? 'Здание'} К${bi + 1}`
    const hgt = Math.max(3, b.f * 3)
    const bPl = placement(0, 0, 0, sitePl)
    const building = add(
      `IFCBUILDING('${guid()}',${oh},'${esc(bname)}',$,$,${bPl},$,$,.ELEMENT.,$,$,$)`,
    )
    buildings.push(building)
    const stPl = placement(0, 0, 0, bPl)
    const storey = add(
      `IFCBUILDINGSTOREY('${guid()}',${oh},'${esc('Отм. 0.000')}',$,$,${stPl},$,$,.ELEMENT.,0.)`,
    )
    add(`IFCRELAGGREGATES('${guid()}',${oh},$,$,${building},(${storey}))`)
    const related: string[] = []
    if (b.t === 'podium') {
      const podH = Math.max(3, b.f * 3)
      element('Стилобат', 'PODIUM', rectSolid(b.x, b.y, 0, b.w, b.h, podH), stPl, related)
      for (const [ki, k] of (b.kids ?? []).entries())
        element(
          `${TYPE_NAME[k.t] ?? 'Башня'} ${ki + 1}`,
          k.t.toUpperCase(),
          rectSolid(k.x, k.y, podH, k.w, k.h, Math.max(3, k.f * 3)),
          stPl,
          related,
        )
      for (const [zi, z0] of (b.zones ?? []).entries())
        element(
          `Зона отдыха ${zi + 1}`,
          'LANDSCAPE',
          rectSolid(z0.x, z0.y, podH, z0.w, z0.h, 0.3),
          stPl,
          related,
        )
    } else {
      element(bname, b.t.toUpperCase(), rectSolid(b.x, b.y, 0, b.w, b.h, hgt), stPl, related)
    }
    for (const [ti, pl] of (b.terr ?? []).entries())
      if (pl.length >= 3)
        element(
          `Прилегающая территория ${ti + 1}`,
          'TERRITORY',
          polySolid(pl, 0, 0.3),
          stPl,
          related,
        )
    if (related.length)
      add(
        `IFCRELCONTAINEDINSPATIALSTRUCTURE('${guid()}',${oh},$,$,(${related.join(',')}),${storey})`,
      )
  })

  if (buildings.length)
    add(`IFCRELAGGREGATES('${guid()}',${oh},$,$,${site},(${buildings.join(',')}))`)

  /* общий двор и благоустройство — элементы внутри участка */
  const yardRelated: string[] = []
  const yardPl = placement(0, 0, 0, sitePl)
  if (court)
    yardRelated.push(
      add(
        `IFCBUILDINGELEMENTPROXY('${guid()}',${oh},'${esc('Общий двор')}',$,'LANDSCAPE',${yardPl},${shape(rectSolid(court.x, court.y, 0, court.w, court.h, 0.25))},$,$)`,
      ),
    )
  for (const [i, e] of (land ?? []).entries())
    if (e.t !== 'tree')
      yardRelated.push(
        add(
          `IFCBUILDINGELEMENTPROXY('${guid()}',${oh},'${esc(LAND_NAME[e.t] ?? 'Благоустройство')} ${i + 1}',$,'SITEWORK',${yardPl},${shape(rectSolid(e.x, e.y, 0, e.w, e.h, 0.25))},$,$)`,
        ),
      )
  if (yardRelated.length)
    add(
      `IFCRELCONTAINEDINSPATIALSTRUCTURE('${guid()}',${oh},$,$,(${yardRelated.join(',')}),${site})`,
    )

  const dt = new Date().toISOString().replace(/\..+$/, '')
  return [
    'ISO-10303-21;',
    'HEADER;',
    `FILE_DESCRIPTION(('ViewDefinition [CoordinationView]'),'2;1');`,
    `FILE_NAME('genplan.ifc','${dt}',('AIS'),('AIS'),'GenPlan','GenPlan','');`,
    `FILE_SCHEMA(('IFC2X3'));`,
    'ENDSEC;',
    'DATA;',
    ...L,
    'ENDSEC;',
    'END-ISO-10303-21;',
  ].join('\n')
}
