import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, FileText, Pencil, Plus, Trash2 } from 'lucide-react'
import {
  cloudObjDelete,
  cloudObjFileUrl,
  cloudObjList,
  cloudObjSave,
  type ObjFields,
  type ObjKind,
  type ObjRecord,
} from './api'
import { ClashCheck } from './ClashCheck'
import { GenPlan } from './GenPlan'

const inputCls =
  'w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-sm outline-none transition-colors focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20'

const fmtDate = (iso: string) =>
  iso ? new Date(iso + 'T00:00:00').toLocaleDateString('ru-RU') : '—'
const fmtSize = (n: number) =>
  n > 1048576 ? `${(n / 1048576).toFixed(1)} МБ` : `${Math.max(1, Math.round(n / 1024))} КБ`

/* цвет бейджа статуса */
const STATE_CLS: Record<string, string> = {
  issued: 'bg-[#0071E3]/10 text-[#0071E3]',
  in_progress: 'bg-amber-100 text-amber-700',
  scanned: 'bg-amber-100 text-amber-700',
  processed: 'bg-amber-100 text-amber-700',
  expiring: 'bg-amber-100 text-amber-700',
  resolved: 'bg-emerald-100 text-emerald-700',
  documented: 'bg-emerald-100 text-emerald-700',
  valid: 'bg-emerald-100 text-emerald-700',
  closed: 'bg-emerald-100 text-emerald-700',
  expired: 'bg-black/5 text-black/50',
}

type FieldKey = keyof ObjFields
type FieldDef = {
  key: FieldKey | 'files'
  label: string
  span?: number
  type?: 'text' | 'date' | 'select' | 'files'
  options?: Record<string, string>
  list?: string[]
  placeholder?: string
}
type SubDef = {
  id: string
  kind: ObjKind
  title: string
  addTitle: string
  empty: string
  nameLabel: string
  /* показать кнопку проверки коллизий IFC */
  clash?: boolean
  /* кастомный рендер вместо реестра */
  render?: (p: { companyId: string; projectId: string }) => ReactNode
  fields: FieldDef[]
  cols: { label: string; key: string; type?: 'date' | 'state' | 'files' | 'qty' }[]
}

const SK_STATES = { issued: 'Выдано', in_progress: 'На устранении', resolved: 'Устранено' }
const DC_STATES = { scanned: 'Отсканировано', processed: 'Обработано', documented: 'Документы сформированы' }
const PERM_STATES = { valid: 'Действует', expiring: 'Истекает', expired: 'Истёк' }

const MACH_TYPES = [
  'Автокран',
  'Башенный кран',
  'Экскаватор',
  'Бульдозер',
  'Погрузчик',
  'Самосвал',
  'Буровая установка',
  'Автобетононасос',
  'Бетоносмеситель',
  'Подъемник / люлька',
  'Сварочный агрегат',
  'Компрессор',
  'Генератор',
]

const SKUD_ZONES = [
  'Периметр площадки',
  'Проходная',
  'Зона А',
  'Зона Б',
  'Складская зона',
  'Административная зона',
  'Опасная зона',
]

const SKUD_ACCESS = [
  'Биометрия',
  'Карта доступа',
  'Биометрия + карта',
  'Разовый пропуск',
]

const WASTE_TYPES = [
  'Грунт',
  'Строительные отходы',
  'Бетонный лом',
  'Металлолом',
  'Древесина',
  'Мусор ТБО',
]

const OTB_CATEGORIES = [
  'СИЗ',
  'Работы на высоте',
  'Электробезопасность',
  'Пожарная безопасность',
  'Ограждения и знаки',
  'Механизмы и оборудование',
  'Бытовые условия',
]

const SUBS: SubDef[] = [
  {
    id: 'sc',
    kind: 'sc',
    title: 'Стройконтроль',
    addTitle: 'Добавить замечание',
    empty: 'Замечаний нет — добавьте инспекции и предписания строительного контроля',
    nameLabel: 'Предписание / предмет',
    fields: [
      { key: 'date', label: 'Дата', type: 'date' },
      { key: 'supplier', label: 'Кем выдано', placeholder: 'инспектор / орган СК' },
      { key: 'doc_section', label: 'Участок / вид работ', placeholder: 'напр. монолитные работы · оси 1–5' },
      { key: 'text', label: 'Содержание замечания', span: 3 },
      { key: 'journal', label: 'Ответственный за устранение' },
      { key: 'state', label: 'Статус', type: 'select', options: SK_STATES },
      { key: 'files', label: 'Фото / документы', type: 'files', span: 2 },
      { key: 'note', label: 'Примечание', span: 4 },
    ],
    cols: [
      { label: 'Дата', key: 'date', type: 'date' },
      { label: 'Предписание', key: 'name' },
      { label: 'Кем выдано', key: 'supplier' },
      { label: 'Участок / работы', key: 'doc_section' },
      { label: 'Замечание', key: 'text' },
      { label: 'Ответственный', key: 'journal' },
      { label: 'Статус', key: 'state', type: 'state' },
      { label: 'Файлы', key: 'files', type: 'files' },
    ],
  },
  {
    id: 'an',
    kind: 'an',
    title: 'Авторский надзор',
    addTitle: 'Добавить запись',
    empty: 'Записей нет — добавьте инспекции и записи авторского надзора',
    nameLabel: 'Инспекция / предмет',
    fields: [
      { key: 'date', label: 'Дата', type: 'date' },
      { key: 'supplier', label: 'Автор надзора', placeholder: 'кто провёл осмотр' },
      { key: 'doc_section', label: 'Участок / конструктив', placeholder: 'напр. фасад · марка КР' },
      { key: 'text', label: 'Замечание / отклонение от проекта', span: 3 },
      { key: 'journal', label: 'Запись в журнал АН' },
      { key: 'state', label: 'Статус', type: 'select', options: SK_STATES },
      { key: 'files', label: 'Фото / документы', type: 'files', span: 2 },
      { key: 'note', label: 'Примечание', span: 4 },
    ],
    cols: [
      { label: 'Дата', key: 'date', type: 'date' },
      { label: 'Инспекция', key: 'name' },
      { label: 'Автор надзора', key: 'supplier' },
      { label: 'Участок', key: 'doc_section' },
      { label: 'Замечание', key: 'text' },
      { label: 'Запись в журнал АН', key: 'journal' },
      { label: 'Статус', key: 'state', type: 'state' },
      { label: 'Файлы', key: 'files', type: 'files' },
    ],
  },
  {
    id: 'otb',
    kind: 'otb',
    title: 'ОТиТБ',
    addTitle: 'Добавить запись',
    empty: 'Записей нет — добавьте мероприятия и нарушения по охране труда и технике безопасности',
    nameLabel: 'Мероприятие / нарушение',
    fields: [
      { key: 'date', label: 'Дата', type: 'date' },
      { key: 'journal', label: 'Категория', list: OTB_CATEGORIES },
      { key: 'supplier', label: 'Проверяющий / служба', placeholder: 'служба ОТ, инспекция' },
      { key: 'doc_section', label: 'Участок', placeholder: 'место / участок работ' },
      { key: 'text', label: 'Описание', span: 3 },
      { key: 'state', label: 'Статус', type: 'select', options: SK_STATES },
      { key: 'files', label: 'Фото / документы', type: 'files', span: 2 },
      { key: 'note', label: 'Примечание', span: 4 },
    ],
    cols: [
      { label: 'Дата', key: 'date', type: 'date' },
      { label: 'Мероприятие / нарушение', key: 'name' },
      { label: 'Категория', key: 'journal' },
      { label: 'Проверяющий', key: 'supplier' },
      { label: 'Участок', key: 'doc_section' },
      { label: 'Описание', key: 'text' },
      { label: 'Статус', key: 'state', type: 'state' },
      { label: 'Файлы', key: 'files', type: 'files' },
    ],
  },
  {
    id: 'dc',
    kind: 'dc',
    title: 'Цифровой контроль',
    addTitle: 'Добавить сканирование',
    empty: 'Записей нет — добавьте результаты сканирования выполненных объёмов работ',
    nameLabel: 'Объект / участок сканирования',
    fields: [
      { key: 'date', label: 'Дата сканирования', type: 'date' },
      { key: 'doc_section', label: 'Раздел / работы', placeholder: 'напр. АР · перегородки 3 этаж' },
      { key: 'qty', label: 'Объём по скану', placeholder: 'напр. 125' },
      { key: 'unit', label: 'Ед. изм.', placeholder: 'м², м³, шт' },
      { key: 'text', label: 'Отклонение от проекта', span: 3 },
      { key: 'state', label: 'Статус', type: 'select', options: DC_STATES },
      { key: 'files', label: 'Данные сканирования', type: 'files', span: 2 },
      { key: 'note', label: 'Примечание', span: 4 },
    ],
    cols: [
      { label: 'Дата', key: 'date', type: 'date' },
      { label: 'Объект / участок', key: 'name' },
      { label: 'Раздел / работы', key: 'doc_section' },
      { label: 'Объём по скану', key: 'qty', type: 'qty' },
      { label: 'Отклонение от проекта', key: 'text' },
      { label: 'Статус', key: 'state', type: 'state' },
      { label: 'Данные', key: 'files', type: 'files' },
    ],
  },
  {
    id: 'perm',
    kind: 'perm',
    title: 'Допуски',
    addTitle: 'Добавить работника',
    empty: 'Записей нет — добавьте работников, их допуски и документы по видам работ',
    nameLabel: 'ФИО работника',
    fields: [
      { key: 'supplier', label: 'Организация', placeholder: 'работодатель' },
      { key: 'journal', label: 'Профессия / должность' },
      { key: 'doc_section', label: 'Вид работ', placeholder: 'напр. электромонтаж, высота' },
      { key: 'unit', label: '№ документа / удостоверения' },
      { key: 'date', label: 'Срок действия', type: 'date' },
      { key: 'state', label: 'Статус', type: 'select', options: PERM_STATES },
      { key: 'files', label: 'Документы / допуски', type: 'files', span: 2 },
      { key: 'note', label: 'Примечание', span: 4 },
    ],
    cols: [
      { label: 'ФИО', key: 'name' },
      { label: 'Организация', key: 'supplier' },
      { label: 'Профессия', key: 'journal' },
      { label: 'Вид работ', key: 'doc_section' },
      { label: '№ документа', key: 'unit' },
      { label: 'Срок действия', key: 'date', type: 'date' },
      { label: 'Статус', key: 'state', type: 'state' },
      { label: 'Документы', key: 'files', type: 'files' },
    ],
  },
]

const MACH_STATES = { valid: 'Исправна / допущена', expiring: 'Требует ТО', expired: 'Не допущена' }

/* Машины и механизмы — отдельная вкладка объекта */
const MACH_DEF: SubDef = {
  id: 'mach',
  kind: 'mach',
  title: 'Машины и механизмы',
  addTitle: 'Добавить технику',
  empty: 'Записей нет — добавьте машины и механизмы, используемые на строительстве',
  nameLabel: 'Наименование / марка',
  fields: [
    { key: 'journal', label: 'Тип техники', list: MACH_TYPES },
    { key: 'unit', label: 'Гос. / рег. номер' },
    { key: 'supplier', label: 'Владелец / аренда', placeholder: 'организация' },
    { key: 'doc_section', label: 'Ответственный за эксплуатацию' },
    { key: 'date', label: 'Контрольная дата ТО', type: 'date' },
    { key: 'state', label: 'Статус', type: 'select', options: MACH_STATES },
    { key: 'files', label: 'Разрешительная документация', type: 'files', span: 2 },
    { key: 'note', label: 'Примечание', span: 4 },
  ],
  cols: [
    { label: 'Машина / механизм', key: 'name' },
    { label: 'Тип', key: 'journal' },
    { label: 'Гос. номер', key: 'unit' },
    { label: 'Владелец', key: 'supplier' },
    { label: 'Ответственный', key: 'doc_section' },
    { label: 'Дата ТО', key: 'date', type: 'date' },
    { label: 'Статус', key: 'state', type: 'state' },
    { label: 'Документы', key: 'files', type: 'files' },
  ],
}

const SKUD_STATES = { valid: 'Разрешён', expiring: 'Истекает', blocked: 'Заблокирован' }
const CAM_STATES = { valid: 'Работает', in_progress: 'Неисправна', blocked: 'Отключена' }
const WASTE_STATES = { planned: 'Запланировано', in_progress: 'Вывозится', closed: 'Завершено' }

/* СКУД — среда контроля и управления доступом */
const SKUD_SUBS: SubDef[] = [
  {
    id: 'emp',
    kind: 'skud_emp',
    title: 'Сотрудники',
    addTitle: 'Добавить сотрудника',
    empty: 'Записей нет — добавьте сотрудников с доступом на площадку',
    nameLabel: 'ФИО сотрудника',
    fields: [
      { key: 'supplier', label: 'Организация' },
      { key: 'journal', label: 'Должность / профессия' },
      { key: 'doc_section', label: 'Зона доступа', list: SKUD_ZONES },
      { key: 'text', label: 'Способ доступа', list: SKUD_ACCESS },
      { key: 'unit', label: '№ пропуска / ID' },
      { key: 'date', label: 'Доступ до', type: 'date' },
      { key: 'state', label: 'Статус', type: 'select', options: SKUD_STATES },
      { key: 'files', label: 'Документы', type: 'files', span: 2 },
      { key: 'note', label: 'Примечание', span: 4 },
    ],
    cols: [
      { label: 'ФИО', key: 'name' },
      { label: 'Организация', key: 'supplier' },
      { label: 'Должность', key: 'journal' },
      { label: 'Зона доступа', key: 'doc_section' },
      { label: 'Способ', key: 'text' },
      { label: 'Пропуск', key: 'unit' },
      { label: 'Доступ до', key: 'date', type: 'date' },
      { label: 'Статус', key: 'state', type: 'state' },
    ],
  },
  {
    id: 'veh',
    kind: 'skud_veh',
    title: 'Транспорт',
    addTitle: 'Добавить транспорт',
    empty: 'Записей нет — добавьте транспорт с доступом на площадку',
    nameLabel: 'ТС / гос. номер',
    fields: [
      { key: 'supplier', label: 'Организация' },
      { key: 'journal', label: 'Водитель' },
      { key: 'unit', label: 'Тип допуска', list: ['Постоянный', 'Разовый', 'Временный'] },
      { key: 'doc_section', label: 'Назначение / зона', placeholder: 'поставка, вывоз грунта' },
      { key: 'date', label: 'Действует до', type: 'date' },
      { key: 'state', label: 'Статус', type: 'select', options: SKUD_STATES },
      { key: 'files', label: 'Документы', type: 'files', span: 2 },
      { key: 'note', label: 'Примечание', span: 4 },
    ],
    cols: [
      { label: 'ТС / гос. номер', key: 'name' },
      { label: 'Организация', key: 'supplier' },
      { label: 'Водитель', key: 'journal' },
      { label: 'Тип допуска', key: 'unit' },
      { label: 'Назначение', key: 'doc_section' },
      { label: 'Действует до', key: 'date', type: 'date' },
      { label: 'Статус', key: 'state', type: 'state' },
    ],
  },
  {
    id: 'cam',
    kind: 'skud_cam',
    title: 'Видеонаблюдение',
    addTitle: 'Добавить камеру',
    empty: 'Записей нет — добавьте точки видеонаблюдения и их статус',
    nameLabel: 'Камера / точка',
    fields: [
      { key: 'doc_section', label: 'Зона обзора', list: SKUD_ZONES },
      { key: 'journal', label: 'Тип', list: ['Стационарная', 'Поворотная', 'Тепловизор', 'Купольная'] },
      { key: 'supplier', label: 'Ответственный', placeholder: 'кто проверяет' },
      { key: 'date', label: 'Дата проверки', type: 'date' },
      { key: 'state', label: 'Статус', type: 'select', options: CAM_STATES },
      { key: 'note', label: 'Примечание', span: 4 },
    ],
    cols: [
      { label: 'Камера / точка', key: 'name' },
      { label: 'Зона обзора', key: 'doc_section' },
      { label: 'Тип', key: 'journal' },
      { label: 'Ответственный', key: 'supplier' },
      { label: 'Дата проверки', key: 'date', type: 'date' },
      { label: 'Статус', key: 'state', type: 'state' },
      { label: 'Примечание', key: 'note' },
    ],
  },
  {
    id: 'waste',
    kind: 'skud_waste',
    title: 'Вывоз отходов и грунта',
    addTitle: 'Добавить вывоз',
    empty: 'Записей нет — добавьте рейсы вывоза отходов и грунтов',
    nameLabel: 'Материал / тип',
    fields: [
      { key: 'journal', label: 'Класс отходов / грунта', list: WASTE_TYPES },
      { key: 'qty', label: 'Объём', placeholder: 'напр. 20' },
      { key: 'unit', label: 'Ед. изм.', placeholder: 'м³, т' },
      { key: 'supplier', label: 'Перевозчик' },
      { key: 'doc_section', label: 'Машина / гос. номер', placeholder: 'ТС и водитель' },
      { key: 'text', label: 'Полигон / место вывоза' },
      { key: 'date', label: 'Дата', type: 'date' },
      { key: 'state', label: 'Статус', type: 'select', options: WASTE_STATES },
      { key: 'files', label: 'Накладные / документы', type: 'files', span: 2 },
      { key: 'note', label: 'Примечание', span: 4 },
    ],
    cols: [
      { label: 'Дата', key: 'date', type: 'date' },
      { label: 'Материал', key: 'name' },
      { label: 'Класс', key: 'journal' },
      { label: 'Объём', key: 'qty', type: 'qty' },
      { label: 'Перевозчик', key: 'supplier' },
      { label: 'Машина', key: 'doc_section' },
      { label: 'Полигон', key: 'text' },
      { label: 'Статус', key: 'state', type: 'state' },
      { label: 'Документы', key: 'files', type: 'files' },
    ],
  },
]

const DEV_DISCIPLINES = [
  'АР', 'КР', 'КЖ', 'КМ', 'КД', 'ОВ', 'ВК', 'ЭО', 'СС', 'ПОС', 'ТХ', 'ГП', 'ПТУ',
]
const NORM_CHECKS = [
  'Полнота комплекта',
  'Оформление документации',
  'Соответствие СП / ГОСТ',
  'Нормы проектирования',
  'Увязка разделов',
  'Правила расчётов',
]
const COLL_TYPES = ['Жёсткая коллизия', 'Мягкая коллизия', 'Недостаточный зазор', 'Пересечение трасс']

const DEV_MODEL_STATES = { draft: 'В разработке', in_progress: 'На проверке', approved: 'Утверждено' }
const DEV_NORM_STATES = { in_progress: 'Проверяется', issued: 'Есть замечания', closed: 'Пройдено' }
const DEV_COLL_STATES = { issued: 'Выявлена', in_progress: 'В работе', closed: 'Устранена' }

/* «Разработка» — среда разработки проектной документации с BIM-модулями */
const DEV_SUBS: SubDef[] = [
  {
    id: 'gp',
    kind: 'genplan',
    title: 'Генплан',
    addTitle: '',
    empty: '',
    nameLabel: '',
    render: (p) => <GenPlan companyId={p.companyId} projectId={p.projectId} />,
    fields: [],
    cols: [],
  },
  {
    id: 'model',
    kind: 'dev_model',
    title: 'Модели и разделы',
    addTitle: 'Добавить модель',
    empty: 'Моделей нет — добавьте разделы и загрузите файлы моделей (IFC, RVT, DWG, DXF)',
    nameLabel: 'Наименование модели / раздела',
    fields: [
      { key: 'journal', label: 'Дисциплина', list: DEV_DISCIPLINES },
      { key: 'unit', label: 'Версия / ревизия', placeholder: 'напр. R3' },
      { key: 'supplier', label: 'Разработчик / ГИП' },
      { key: 'doc_section', label: 'Комплект / стадия', list: ['П', 'РД'] },
      { key: 'date', label: 'Дата обновления', type: 'date' },
      { key: 'state', label: 'Статус', type: 'select', options: DEV_MODEL_STATES },
      { key: 'files', label: 'Файл модели', type: 'files', span: 2 },
      { key: 'note', label: 'Примечание', span: 4 },
    ],
    cols: [
      { label: 'Модель / раздел', key: 'name' },
      { label: 'Дисциплина', key: 'journal' },
      { label: 'Версия', key: 'unit' },
      { label: 'Разработчик', key: 'supplier' },
      { label: 'Комплект', key: 'doc_section' },
      { label: 'Обновлена', key: 'date', type: 'date' },
      { label: 'Статус', key: 'state', type: 'state' },
      { label: 'Файлы', key: 'files', type: 'files' },
    ],
  },
  {
    id: 'norm',
    kind: 'dev_norm',
    title: 'Нормоконтроль',
    addTitle: 'Добавить проверку',
    empty: 'Проверок нет — добавьте проверки нормоконтроля документации',
    nameLabel: 'Документ / комплект',
    fields: [
      { key: 'journal', label: 'Тип проверки', list: NORM_CHECKS },
      { key: 'supplier', label: 'Нормоконтролёр' },
      { key: 'doc_section', label: 'Раздел / листы', placeholder: 'напр. КР-0.01 — листы 12–15' },
      { key: 'text', label: 'Замечания', span: 3 },
      { key: 'date', label: 'Дата', type: 'date' },
      { key: 'state', label: 'Результат', type: 'select', options: DEV_NORM_STATES },
      { key: 'files', label: 'Замечания / отчёт', type: 'files', span: 2 },
      { key: 'note', label: 'Примечание', span: 4 },
    ],
    cols: [
      { label: 'Дата', key: 'date', type: 'date' },
      { label: 'Документ', key: 'name' },
      { label: 'Тип проверки', key: 'journal' },
      { label: 'Нормоконтролёр', key: 'supplier' },
      { label: 'Раздел / листы', key: 'doc_section' },
      { label: 'Замечания', key: 'text' },
      { label: 'Результат', key: 'state', type: 'state' },
      { label: 'Отчёт', key: 'files', type: 'files' },
    ],
  },
  {
    id: 'coll',
    kind: 'dev_coll',
    title: 'Проверка коллизий',
    addTitle: 'Добавить коллизию',
    clash: true,
    empty: 'Коллизий нет — добавьте результаты проверки коллизий модели',
    nameLabel: 'Коллизия / элементы',
    fields: [
      { key: 'journal', label: 'Тип коллизии', list: COLL_TYPES },
      { key: 'doc_section', label: 'Модель / разделы', placeholder: 'напр. КР × ОВ · ось 5/Б' },
      { key: 'supplier', label: 'Ответственный' },
      { key: 'text', label: 'Описание / координаты', span: 3 },
      { key: 'date', label: 'Дата', type: 'date' },
      { key: 'state', label: 'Статус', type: 'select', options: DEV_COLL_STATES },
      { key: 'files', label: 'Отчёт коллизий', type: 'files', span: 2 },
      { key: 'note', label: 'Примечание', span: 4 },
    ],
    cols: [
      { label: 'Дата', key: 'date', type: 'date' },
      { label: 'Коллизия', key: 'name' },
      { label: 'Тип', key: 'journal' },
      { label: 'Модель / разделы', key: 'doc_section' },
      { label: 'Ответственный', key: 'supplier' },
      { label: 'Описание', key: 'text' },
      { label: 'Статус', key: 'state', type: 'state' },
      { label: 'Отчёт', key: 'files', type: 'files' },
    ],
  },
]

const EMPTY_FORM: ObjFields = {
  name: '',
  unit: '',
  qty: '',
  note: '',
  journal: '',
  date: '',
  text: '',
  supplier: '',
  doc_section: '',
  state: '',
}

function SubTabs({
  subs,
  companyId,
  projectId,
}: {
  subs: SubDef[]
  companyId: string
  projectId: string
}) {
  const [sub, setSub] = useState(subs[0].id)
  const cur = subs.find((s) => s.id === sub) ?? subs[0]
  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-1.5">
        {subs.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSub(s.id)}
            className={`rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${
              sub === s.id ? 'bg-[#0071E3] text-white' : 'bg-white text-[#1D1D1F] hover:bg-black/5'
            }`}
          >
            {s.title}
          </button>
        ))}
      </div>
      {cur.render ? (
        <div key={cur.id}>{cur.render({ companyId, projectId })}</div>
      ) : (
        <RegistryTable key={cur.id} cfg={cur} companyId={companyId} projectId={projectId} />
      )}
    </div>
  )
}

export function ControlPanel({ companyId, projectId }: { companyId: string; projectId: string }) {
  return <SubTabs subs={SUBS} companyId={companyId} projectId={projectId} />
}

export function MachinesPanel({ companyId, projectId }: { companyId: string; projectId: string }) {
  return <RegistryTable cfg={MACH_DEF} companyId={companyId} projectId={projectId} />
}

export function SkudPanel({ companyId, projectId }: { companyId: string; projectId: string }) {
  return <SubTabs subs={SKUD_SUBS} companyId={companyId} projectId={projectId} />
}

export function DevPanel({ companyId, projectId }: { companyId: string; projectId: string }) {
  return <SubTabs subs={DEV_SUBS} companyId={companyId} projectId={projectId} />
}

function RegistryTable({
  cfg,
  companyId,
  projectId,
}: {
  cfg: SubDef
  companyId: string
  projectId: string
}) {
  const [items, setItems] = useState<ObjRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [form, setForm] = useState<ObjFields>(EMPTY_FORM)
  const [files, setFiles] = useState<File[]>([])
  const [saving, setSaving] = useState(false)
  const [editId, setEditId] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const load = () => {
    setLoading(true)
    cloudObjList(companyId, projectId, cfg.kind)
      .then((r) => setItems(r.items))
      .catch(() => setError('Не удалось загрузить'))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    setItems([])
    setAddOpen(false)
    setEditId('')
    setForm(EMPTY_FORM)
    setFiles([])
    setError(null)
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, projectId, cfg.kind])

  const set = (k: keyof ObjFields, v: string) => setForm((f) => ({ ...f, [k]: v }))

  const resetForm = () => {
    setForm(EMPTY_FORM)
    setFiles([])
    setEditId('')
    setAddOpen(false)
    if (fileRef.current) fileRef.current.value = ''
  }

  const submit = async () => {
    setSaving(true)
    setError(null)
    try {
      await cloudObjSave(companyId, projectId, cfg.kind, form, editId, files)
      resetForm()
      load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось сохранить')
    } finally {
      setSaving(false)
    }
  }

  const startEdit = (r: ObjRecord) => {
    setEditId(r.id)
    setForm({
      name: r.name,
      unit: r.unit,
      qty: r.qty,
      note: r.note,
      journal: r.journal,
      date: r.date,
      text: r.text,
      supplier: r.supplier,
      doc_section: r.doc_section,
      state: r.state,
    })
    setFiles([])
    setAddOpen(false)
    if (fileRef.current) fileRef.current.value = ''
  }

  const del = async (r: ObjRecord) => {
    if (!window.confirm(`Удалить запись «${r.name}»?`)) return
    try {
      await cloudObjDelete(r.id)
      setItems((l) => l.filter((x) => x.id !== r.id))
    } catch {
      setError('Не удалось удалить')
    }
  }

  const cellVal = (r: ObjRecord, key: string): string =>
    String((r as unknown as Record<string, unknown>)[key] ?? '')

  const cell = (r: ObjRecord, c: SubDef['cols'][number]) => {
    if (c.type === 'date') {
      return <span className="whitespace-nowrap text-black/70">{fmtDate(cellVal(r, c.key))}</span>
    }
    if (c.type === 'state') {
      const v = cellVal(r, c.key)
      const titles = cfg.fields.find((f) => f.key === 'state')?.options ?? {}
      return v ? (
        <span
          className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-medium ${
            STATE_CLS[v] ?? 'bg-[#0071E3]/10 text-[#0071E3]'
          }`}
        >
          {titles[v] ?? v}
        </span>
      ) : (
        <span className="text-black/35">—</span>
      )
    }
    if (c.type === 'files') {
      return r.files.length === 0 ? (
        <span className="text-xs text-black/35">—</span>
      ) : (
        <div className="flex flex-col gap-0.5">
          {r.files.map((f) => (
            <a
              key={f.id}
              href={cloudObjFileUrl(r.id, f.id)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs text-[#0071E3] hover:underline"
              title={`${f.name} (${fmtSize(f.size)})`}
            >
              <FileText className="h-3 w-3 shrink-0" />
              <span className="max-w-40 truncate">{f.name}</span>
            </a>
          ))}
        </div>
      )
    }
    if (c.type === 'qty') {
      return (
        <span className="whitespace-nowrap text-black/70">
          {cellVal(r, 'qty')}
          {r.unit ? ` ${r.unit}` : ''}
        </span>
      )
    }
    const v = cellVal(r, c.key)
    return v ? (
      <span className={c.key === 'name' ? 'font-medium text-black/85' : 'text-black/70'}>{v}</span>
    ) : (
      <span className="text-black/35">—</span>
    )
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-black/10 bg-white">
      <div className="flex items-center justify-between border-b border-black/10 px-5 py-3">
        <div className="text-sm font-semibold">{cfg.title}</div>
        <div className="flex items-center gap-2">
          {cfg.clash && (
            <ClashCheck companyId={companyId} projectId={projectId} onDone={load} />
          )}
          <button
          type="button"
          onClick={() => {
            setForm(EMPTY_FORM)
            setFiles([])
            setEditId('')
            setAddOpen((v) => !v)
          }}
          className="flex items-center gap-1.5 rounded-xl bg-[#0071E3] px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0062c4]"
        >
            <Plus className="h-4 w-4" />
            {cfg.addTitle}
          </button>
        </div>
      </div>

      {(addOpen || editId) && (
        <div className="border-b border-black/10 bg-[#0071E3]/5 px-5 py-3">
          <div className="grid gap-3 md:grid-cols-6">
            <label className="block md:col-span-2">
              <span className="mb-1 block text-xs text-black/50">{cfg.nameLabel}</span>
              <input
                className={inputCls}
                value={form.name ?? ''}
                onChange={(e) => set('name', e.target.value)}
              />
            </label>
            {cfg.fields.map((f) => (
              <label key={f.key} className={`block md:col-span-${f.span ?? 1}`}>
                <span className="mb-1 block text-xs text-black/50">{f.label}</span>
                {f.type === 'files' ? (
                  <input
                    ref={fileRef}
                    type="file"
                    multiple
                    className="w-full text-sm"
                    onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
                  />
                ) : f.type === 'select' ? (
                  <select
                    className={inputCls}
                    value={(form[f.key as FieldKey] as string) ?? ''}
                    onChange={(e) => set(f.key as FieldKey, e.target.value)}
                  >
                    <option value="">—</option>
                    {Object.entries(f.options ?? {}).map(([v, t]) => (
                      <option key={v} value={v}>
                        {t}
                      </option>
                    ))}
                  </select>
                ) : (
                  <>
                    <input
                      type={f.type === 'date' ? 'date' : 'text'}
                      list={f.list ? `ctl-${f.key}` : undefined}
                      className={inputCls}
                      value={(form[f.key as FieldKey] as string) ?? ''}
                      placeholder={f.placeholder}
                      onChange={(e) => set(f.key as FieldKey, e.target.value)}
                    />
                    {f.list && (
                      <datalist id={`ctl-${f.key}`}>
                        {f.list.map((v) => (
                          <option key={v} value={v} />
                        ))}
                      </datalist>
                    )}
                  </>
                )}
              </label>
            ))}
            <div className="flex items-end gap-2 md:col-span-2">
              <button
                onClick={submit}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0071E3] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0062c4] disabled:opacity-50"
              >
                <Check className="h-4 w-4" /> {saving ? 'Сохранение…' : 'Сохранить'}
              </button>
              <button
                onClick={resetForm}
                className="rounded-xl border border-black/10 px-3 py-2 text-sm text-black/60 transition-colors hover:bg-black/5"
              >
                Отмена
              </button>
            </div>
          </div>
        </div>
      )}

      {error && <div className="border-b border-red-100 bg-red-50 px-5 py-2.5 text-sm text-red-600">{error}</div>}

      {loading ? (
        <div className="px-5 py-8 text-sm text-black/40">Загрузка…</div>
      ) : items.length === 0 ? (
        <div className="px-5 py-8 text-sm text-black/40">{cfg.empty}</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-black/10 text-left text-xs uppercase tracking-wider text-black/40">
                {cfg.cols.map((c) => (
                  <th key={c.label} className="px-5 py-3 font-medium">
                    {c.label}
                  </th>
                ))}
                <th className="w-24 px-5 py-3" />
              </tr>
            </thead>
            <tbody>
              {items.map((r) => (
                <tr key={r.id} className="border-b border-black/5 last:border-0">
                  {cfg.cols.map((c) => (
                    <td key={c.label} className="max-w-56 truncate px-5 py-3 text-sm">
                      {cell(r, c)}
                    </td>
                  ))}
                  <td className="whitespace-nowrap px-5 py-3 text-right">
                    <button
                      type="button"
                      title="Редактировать"
                      onClick={() => startEdit(r)}
                      className="mr-1 inline-flex h-7 w-7 items-center justify-center rounded-lg text-black/40 transition-colors hover:bg-black/5 hover:text-[#0071E3]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Удалить"
                      onClick={() => void del(r)}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-black/40 transition-colors hover:bg-black/5 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

