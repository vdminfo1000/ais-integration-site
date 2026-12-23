export type ServiceCategory =
  | 'all'
  | 'bim'
  | 'site'
  | 'monitoring'
  | 'analytics'

export interface ServiceItem {
  id: string
  category: Exclude<ServiceCategory, 'all'>
  categoryLabel: string
  title: string
  shortDescription: string
  metric: string
  metricLabel: string
  timeline: string
  audience: string
  included: string[]
  outcome: string
}

export interface LifecycleStage {
  id: 'design' | 'build' | 'operate'
  label: string
  title: string
  summary: string
  metrics: { label: string; value: string }[]
  activeLayer: string
}

export interface ProcessStep {
  number: string
  title: string
  duration: string
  summary: string
  deliverable: string
}

export interface CaseStudy {
  id: string
  tag: string
  title: string
  location: string
  challenge: string
  result: string
  kpiValue: string
  kpiLabel: string
}

export interface SolutionProfile {
  roleId: 'developer' | 'contractor' | 'industrial' | 'techclient'
  roleLabel: string
  summary: string
  recommendedServices: string[]
  effects: Record<
    'small' | 'medium' | 'large',
    {
      timeline: string
      savings: string
      scheduleGain: string
    }
  >
}

export const COMPANY_METRICS = [
  { value: '120+', label: 'цифровых объектов введено в работу' },
  { value: '−24%', label: 'среднее сокращение простоев на площадке' },
  { value: '98%', label: 'точность контроля бюджета и объёмов' },
]

export const COMPANY_PRINCIPLES = [
  {
    title: 'Единая среда данных',
    description:
      'Проектировщики, техзаказчик и подрядчики работают с актуальными чертежами и графиками в одном пространстве.',
  },
  {
    title: 'Внедрение без остановки стройки',
    description:
      'Запускаем пилот на одном участке за 3–4 недели, обучаем команду на реальных задачах и масштабируем поэтапно.',
  },
  {
    title: 'Измеримый эффект в цифрах',
    description:
      'До старта фиксируем целевые показатели: сокращение коллизий, скорость согласований и прозрачность факта работ.',
  },
]

export const LIFECYCLE_STAGES: LifecycleStage[] = [
  {
    id: 'design',
    label: 'Проектирование',
    title: 'BIM-модель и проверка коллизий',
    summary:
      'Объединяем архитектурные, конструктивные и инженерные разделы в единую модель с автоматическим поиском пересечений до выхода на площадку.',
    metrics: [
      { label: 'Коллизии до стройки', value: '−38%' },
      { label: 'Скорость согласования', value: '×2.4' },
    ],
    activeLayer: 'Инженерные сети и конструктив',
  },
  {
    id: 'build',
    label: 'Стройплощадка',
    title: 'План-факт и строительный контроль',
    summary:
      'Мобильный технадзор, фотофиксация с привязкой к чертежам, контроль графиков подрядчиков и автоматическое формирование исполнительной документации.',
    metrics: [
      { label: 'Соблюдение сроков', value: '96%' },
      { label: 'Простои техники', value: '−24%' },
    ],
    activeLayer: 'Секции, графики и фотофиксация',
  },
  {
    id: 'operate',
    label: 'Эксплуатация',
    title: 'Цифровой паспорт объекта',
    summary:
      'Передаём управляющей компании актуальную информационную модель с паспортами оборудования, регламентами ТО и датчиками инженерных систем.',
    metrics: [
      { label: 'Расходы на ТО', value: '−18%' },
      { label: 'Доступ к данным', value: '100%' },
    ],
    activeLayer: 'Телеметрия и паспорта систем',
  },
]

export const SERVICE_CATEGORIES: { id: ServiceCategory; label: string }[] = [
  { id: 'all', label: 'Все направления' },
  { id: 'bim', label: 'BIM и проектирование' },
  { id: 'site', label: 'Управление стройкой' },
  { id: 'monitoring', label: 'Мониторинг и IoT' },
  { id: 'analytics', label: 'Аналитика и ERP' },
]

export const SERVICES: ServiceItem[] = [
  {
    id: 'bim-cde',
    category: 'bim',
    categoryLabel: 'BIM и проектирование',
    title: 'Среда общих данных (СОД) и BIM-координация',
    shortDescription:
      'Единое хранилище моделей и чертежей с версионностью, автоматической проверкой коллизий и согласованием.',
    metric: '−38%',
    metricLabel: 'ошибок в проекте',
    timeline: '4–6 недель',
    audience: 'Девелоперы, проектные институты, техзаказчики',
    included: [
      'Настройка среды общих данных и ролевой модели доступа',
      'Регламент обмена моделями (EIR / BEP) под стандарты компании',
      'Автоматические проверки коллизий и выгрузка ведомостей объёмов',
      'Обучение ГИПов и BIM-координаторов на пилотном объекте',
    ],
    outcome:
      'Сокращение переделок на стройплощадке и прозрачная история каждого изменения в рабочей документации.',
  },
  {
    id: 'field-control',
    category: 'site',
    categoryLabel: 'Управление стройкой',
    title: 'Цифровой строительный контроль и технадзор',
    shortDescription:
      'Фиксация замечаний на плане с мобильного устройства, контроль устранения и электронные акты скрытых работ.',
    metric: '×3',
    metricLabel: 'быстрее закрытие актов',
    timeline: '3–4 недели',
    audience: 'Техзаказчики, службы стройконтроля, генподрядчики',
    included: [
      'Мобильное приложение для инженеров на площадке с офлайн-режимом',
      'Привязка фото и замечаний напрямую к этажам и помещениям',
      'Автоматические уведомления подрядчикам и контроль сроков устранения',
      'Формирование предписаний и актов АОСР по шаблонам',
    ],
    outcome:
      'Руководитель в реальном времени видит статус качества по каждому подрядчику и этажу без бумажных журналов.',
  },
  {
    id: 'schedule-4d',
    category: 'site',
    categoryLabel: 'Управление стройкой',
    title: '4D-планирование и контроль графиков (План-Факт)',
    shortDescription:
      'Связь календарно-сетевого графика с BIM-моделью и ежедневным фактом выполненных объёмов.',
    metric: '96%',
    metricLabel: 'точность прогноза сроков',
    timeline: '5–8 недель',
    audience: 'Руководители проектов, ПТО, генподрядчики',
    included: [
      'Интеграция графиков (MS Project / Primavera) с информационной моделью',
      'Еженедельный сбор факта с площадки и расчёт освоенного объёма',
      'Выявление критических отклонений за 2–4 недели до срыва сроков',
      'Интерактивный дашборд прогресса по секциям и видам работ',
    ],
    outcome:
      'Раннее предупреждение отставаний и объективная база для приёмки объёмов у субподрядчиков.',
  },
  {
    id: 'iot-monitoring',
    category: 'monitoring',
    categoryLabel: 'Мониторинг и IoT',
    title: 'Умный мониторинг площадки, техники и персонала',
    shortDescription:
      'Видеоаналитика, датчики прогрева бетона, контроль доступа и учёт загрузки спецтехники на объекте.',
    metric: '−24%',
    metricLabel: 'простоев техники',
    timeline: '4–6 недель',
    audience: 'Генподрядчики, промышленные строительные компании',
    included: [
      'Датчики температуры и прочности бетона с уведомлениями',
      'СКУД с биометрией и учётом фактического рабочего времени бригад',
      'Телематика спецтехники и контроль расхода топлива',
      'Видеоаналитика соблюдения СИЗ и динамики на критических узлах',
    ],
    outcome:
      'Снижение непроизводительных потерь, повышение безопасности и точный учёт ресурсов на площадке.',
  },
  {
    id: 'budget-erp',
    category: 'analytics',
    categoryLabel: 'Аналитика и ERP',
    title: 'Управленческая аналитика и интеграция с ERP / 1С',
    shortDescription:
      'Сквозная связь смет, закупок, актов КС-2/КС-3 и финансового бюджета в единой панели руководителя.',
    metric: '100%',
    metricLabel: 'прозрачность бюджета',
    timeline: '6–10 недель',
    audience: 'Финансовые директора, собственники, девелоперы',
    included: [
      'Автоматический обмен данными между 1С, сметами и системами стройконтроля',
      'Контроль лимитно-заборных карт и отклонений по закупкам материалов',
      'Сводные BI-дашборды по портфелю объектов в реальном времени',
      'Прогнозирование денежного потока и маржинальности проектов',
    ],
    outcome:
      'Оперативный контроль себестоимости без ручной сводки таблиц из десятков подразделений.',
  },
  {
    id: 'digital-twin',
    category: 'bim',
    categoryLabel: 'BIM и проектирование',
    title: 'Цифровой двойник и передача в эксплуатацию',
    shortDescription:
      'Формирование исполнительной BIM-модели с паспортами оборудования для эффективной эксплуатации здания.',
    metric: '−18%',
    metricLabel: 'затрат на эксплуатацию',
    timeline: '4–8 недель',
    audience: 'Управляющие компании, коммерческая недвижимость, промышленность',
    included: [
      'Актуализация BIM-модели по факту строительства (As-Built)',
      'Наполнение модели паспортами, гарантиями и схемами обслуживания',
      'Интеграция с BMS / диспетчеризацией инженерных систем',
      'QR-маркировка ключевого оборудования для быстрой работы службы эксплуатации',
    ],
    outcome:
      'Бесшовная передача объекта от стройки к эксплуатации без потери проектной и исполнительной информации.',
  },
]

export const PROCESS_STEPS: ProcessStep[] = [
  {
    number: '01',
    title: 'Аудит процессов',
    duration: '1–2 недели',
    summary:
      'Изучаем текущие маршруты документации, отчётности и узкие места на одном или нескольких объектах. Не навязываем лишних модулей.',
    deliverable: 'Дорожная карта цифровизации и расчёт экономического эффекта',
  },
  {
    number: '02',
    title: 'Пилотный запуск',
    duration: '3–4 недели',
    summary:
      'Разворачиваем решение на одном пилотном участке или проекте, подключаем ключевых инженеров и проверяем гипотезы на реальных данных.',
    deliverable: 'Работающий цифровой контур и измеренные метрики пилота',
  },
  {
    number: '03',
    title: 'Масштабирование',
    duration: '1–2 месяца',
    summary:
      'Интегрируем систему с 1С/ERP и корпоративной инфраструктурой, утверждаем регламенты и переносим все активные объекты.',
    deliverable: 'Единая система управления портфелем проектов и обученная команда',
  },
  {
    number: '04',
    title: 'Сопровождение',
    duration: 'Постоянно',
    summary:
      'Выделенная линия технической поддержки, регулярный аудит качества данных и развитие функциональности под новые задачи компании.',
    deliverable: 'SLA-поддержка и ежеквартальный отчёт по эффективности',
  },
]

export const CASE_STUDIES: CaseStudy[] = [
  {
    id: 'zhk-nord',
    tag: 'Жилой девелопмент',
    title: 'ЖК «Северный квартал» — 145 000 м²',
    location: 'Москва',
    challenge:
      'Разрозненные отчёты 18 субподрядчиков и задержки приёмки скрытых работ до 10 дней.',
    result:
      'Внедрили среду общих данных и мобильный стройконтроль с фотофиксацией по секциям.',
    kpiValue: '−31%',
    kpiLabel: 'время согласования и закрытия замечаний',
  },
  {
    id: 'logopark',
    tag: 'Промышленное строительство',
    title: 'Логистический хаб класса А — 82 000 м²',
    location: 'Московская область',
    challenge:
      'Превышение бюджета по монолитным работам и слабая видимость загрузки техники.',
    result:
      'Подключили 4D-график, датчики прогрева бетона и сквозную аналитику с 1С.',
    kpiValue: '42 млн ₽',
    kpiLabel: 'подтверждённая экономия на одном объекте',
  },
  {
    id: 'bizcenter',
    tag: 'Коммерческая недвижимость',
    title: 'Бизнес-центр «Меридиан» — 54 000 м²',
    location: 'Санкт-Петербург',
    challenge:
      'Большое число проектных коллизий инженерных систем и потери данных при передаче в УК.',
    result:
      'Провели BIM-координацию и собрали исполнительный цифровой паспорт здания.',
    kpiValue: '−44%',
    kpiLabel: 'количество переделок на этапе монтажа сетей',
  },
]

export const SOLUTION_PROFILES: SolutionProfile[] = [
  {
    roleId: 'developer',
    roleLabel: 'Девелопер / Застройщик',
    summary:
      'Фокус на соблюдении сроков ввода, прозрачности бюджета и едином контроле всех подрядчиков по портфелю.',
    recommendedServices: [
      'Среда общих данных (СОД) и BIM-координация',
      'Цифровой строительный контроль и технадзор',
      'Управленческая аналитика и интеграция с ERP / 1С',
    ],
    effects: {
      small: { timeline: '4–5 недель', savings: 'до 5–7% бюджета', scheduleGain: '−15% задержек' },
      medium: { timeline: '6–8 недель', savings: 'до 7–10% бюджета', scheduleGain: '−22% задержек' },
      large: { timeline: '8–12 недель', savings: 'до 9–12% бюджета', scheduleGain: '−28% задержек' },
    },
  },
  {
    roleId: 'contractor',
    roleLabel: 'Генподрядчик',
    summary:
      'Фокус на ежедневном плане-факте, загрузке бригад и техники, а также быстром закрытии КС-2 и исполнительной документации.',
    recommendedServices: [
      '4D-планирование и контроль графиков (План-Факт)',
      'Умный мониторинг площадки, техники и персонала',
      'Цифровой строительный контроль и технадзор',
    ],
    effects: {
      small: { timeline: '3–4 недели', savings: '−18% простоев', scheduleGain: '×2 быстрее КС-2' },
      medium: { timeline: '5–6 недель', savings: '−24% простоев', scheduleGain: '×2.5 быстрее КС-2' },
      large: { timeline: '6–9 недель', savings: '−28% простоев', scheduleGain: '×3 быстрее КС-2' },
    },
  },
  {
    roleId: 'industrial',
    roleLabel: 'Промышленный объект',
    summary:
      'Фокус на безопасности, точности монтажа сложных инженерных систем, контроле бетонных работ и передаче цифрового двойника.',
    recommendedServices: [
      'Среда общих данных (СОД) и BIM-координация',
      'Умный мониторинг площадки, техники и персонала',
      'Цифровой двойник и передача в эксплуатацию',
    ],
    effects: {
      small: { timeline: '5–6 недель', savings: '−30% коллизий', scheduleGain: '−15% затрат на ТО' },
      medium: { timeline: '7–9 недель', savings: '−38% коллизий', scheduleGain: '−18% затрат на ТО' },
      large: { timeline: '10–12 недель', savings: '−42% коллизий', scheduleGain: '−20% затрат на ТО' },
    },
  },
  {
    roleId: 'techclient',
    roleLabel: 'Технический заказчик',
    summary:
      'Фокус на независимом аудите объёмов, оперативной фиксации дефектов и юридически значимом электронном документообороте.',
    recommendedServices: [
      'Цифровой строительный контроль и технадзор',
      '4D-планирование и контроль графиков (План-Факт)',
      'Среда общих данных (СОД) и BIM-координация',
    ],
    effects: {
      small: { timeline: '3 недели', savings: '×2.5 скорость проверок', scheduleGain: '100% фотоархив' },
      medium: { timeline: '4–5 недель', savings: '×3 скорость проверок', scheduleGain: '100% фотоархив' },
      large: { timeline: '6–8 недель', savings: '×3.5 скорость проверок', scheduleGain: '100% фотоархив' },
    },
  },
]

/* ------------------------------------------------------------------ */
/* Единая модель редактируемого контента сайта (используется CMS)      */
/* ------------------------------------------------------------------ */

export interface NavLink {
  href: string
  label: string
}

export interface CtaButton {
  label: string
  href: string
}

export interface SiteContent {
  meta: {
    title: string
    description: string
  }
  nav: {
    brand: string
    links: NavLink[]
  }
  hero: {
    eyebrow: string
    titleTop: string
    titleAccent: string
    subtitle: string
    primaryCta: CtaButton
    secondaryCta: CtaButton
    twinBadge: string
    layerButtons: { structure: string; engineering: string; telemetry: string }
    stages: LifecycleStage[]
  }
  about: {
    eyebrow: string
    title: string
    lead: string
    metrics: { value: string; label: string }[]
    principles: { title: string; description: string }[]
  }
  services: {
    eyebrow: string
    title: string
    subtitle: string
    categories: { id: ServiceCategory; label: string }[]
    items: ServiceItem[]
    labels: {
      launchTime: string
      targetEffect: string
      audience: string
      included: string
      outcome: string
      requestCta: string
      close: string
    }
  }
  selector: {
    eyebrow: string
    title: string
    step1: string
    step2: string
    scales: { id: 'small' | 'medium' | 'large'; label: string; score: number }[]
    profiles: SolutionProfile[]
    optimalLabel: string
    recommendedLabel: string
    indexLabel: string
    effectLabels: { timeline: string; savings: string; scheduleGain: string }
    footnote: string
    cta: string
  }
  process: {
    eyebrow: string
    title: string
    stagePrefix: string
    resultLabel: string
    steps: ProcessStep[]
  }
  cases: {
    eyebrow: string
    title: string
    challengeLabel: string
    solutionLabel: string
    items: CaseStudy[]
  }
  contact: {
    eyebrow: string
    title: string
    lead: string
    selectedTopicLabel: string
    phoneDisplay: string
    phoneHref: string
    email: string
    hours: string
    hoursNote: string
    phoneLabel: string
    emailLabel: string
    hoursLabel: string
    callBtn: string
    writeBtn: string
  }
  footer: {
    tagline: string
    links: NavLink[]
    requisites: {
      company: string
      inn: string
      ogrn: string
      address: string
      postalAddress: string
      email: string
      phone: string
    }
  }
}

export type SiteSection = keyof SiteContent

export const SITE_SECTIONS: { id: SiteSection; title: string }[] = [
  { id: 'meta', title: 'SEO (заголовок и описание)' },
  { id: 'nav', title: 'Меню и шапка' },
  { id: 'hero', title: 'Главный экран' },
  { id: 'about', title: 'О компании' },
  { id: 'services', title: 'Услуги и решения' },
  { id: 'selector', title: 'Конфигуратор решения' },
  { id: 'process', title: 'Этапы внедрения' },
  { id: 'cases', title: 'Кейсы' },
  { id: 'contact', title: 'Контакты' },
  { id: 'footer', title: 'Подвал и реквизиты' },
]

export const DEFAULT_CONTENT: SiteContent = {
  meta: {
    title: 'АИС ИНТЕГРАЦИЯ — Цифровые решения в строительстве',
    description:
      'Внедрение BIM, цифрового контроля стройплощадок, аналитики сроков и бюджетов для девелоперов и генподрядчиков.',
  },
  nav: {
    brand: 'АИС ИНТЕГРАЦИЯ',
    links: [
      { href: '#about', label: 'О компании' },
      { href: '#services', label: 'Услуги' },
      { href: '#selector', label: 'Конфигуратор' },
      { href: '#cases', label: 'Кейсы' },
    ],
  },
  hero: {
    eyebrow: 'АИС ИНТЕГРАЦИЯ · Цифровое строительство',
    titleTop: 'Управляемая стройка.',
    titleAccent: 'В реальном времени.',
    subtitle:
      'Внедряем BIM, цифровой строительный контроль и аналитику бюджетов. Ясная картина по каждому объекту — без перегруженных таблиц и хаоса.',
    primaryCta: { label: 'Подобрать решение', href: '#selector' },
    secondaryCta: { label: 'Смотреть услуги', href: '#services' },
    twinBadge: 'Цифровой двойник объекта · Live',
    layerButtons: {
      structure: 'Конструктив',
      engineering: 'Инженерные сети',
      telemetry: 'Контроль и датчики',
    },
    stages: LIFECYCLE_STAGES,
  },
  about: {
    eyebrow: 'О компании',
    title: 'Прозрачность, встроенная в каждый этап стройки.',
    lead: '«АИС ИНТЕГРАЦИЯ» объединяет инженеров строительного контроля, BIM-архитекторов и ИТ-разработчиков. Мы создаём простые в работе цифровые контуры, которыми ежедневно пользуются на площадке и в офисе.',
    metrics: COMPANY_METRICS,
    principles: COMPANY_PRINCIPLES,
  },
  services: {
    eyebrow: 'Услуги и решения',
    title: 'Модульная архитектура. Только то, что нужно объекту.',
    subtitle: 'Нажмите на любую карточку, чтобы открыть состав внедрения и сроки.',
    categories: SERVICE_CATEGORIES,
    items: SERVICES,
    labels: {
      launchTime: 'Срок запуска',
      targetEffect: 'Целевой эффект',
      audience: 'Кому подходит',
      included: 'Что входит во внедрение',
      outcome: 'Результат для бизнеса',
      requestCta: 'Запросить расчёт по услуге',
      close: 'Закрыть',
    },
  },
  selector: {
    eyebrow: 'Конфигуратор решения',
    title: 'Настройте цифровой контур под ваш масштаб.',
    step1: '1. Выберите профиль компании',
    step2: '2. Масштаб объекта или портфеля',
    scales: [
      { id: 'small', label: 'До 15 000 м²', score: 68 },
      { id: 'medium', label: '15 000 – 50 000 м²', score: 84 },
      { id: 'large', label: 'Более 50 000 м²', score: 96 },
    ],
    profiles: SOLUTION_PROFILES,
    optimalLabel: 'Оптимальный набор',
    recommendedLabel: 'Рекомендуемые модули',
    indexLabel: 'Индекс цифровой управляемости',
    effectLabels: {
      timeline: 'Запуск пилота',
      savings: 'Экономический эффект',
      scheduleGain: 'Операционный эффект',
    },
    footnote: 'Расчёт стоимости и план пилота — за 2 рабочих дня',
    cta: 'Получить план внедрения',
  },
  process: {
    eyebrow: 'Процесс внедрения',
    title: 'Четыре шага до работающей системы.',
    stagePrefix: 'Этап',
    resultLabel: 'Результат этапа',
    steps: PROCESS_STEPS,
  },
  cases: {
    eyebrow: 'Реализованные проекты',
    title: 'Измеримый результат на реальных объектах.',
    challengeLabel: 'Задача:',
    solutionLabel: 'Решение:',
    items: CASE_STUDIES,
  },
  contact: {
    eyebrow: 'Контакты',
    title: 'Свяжитесь с нами напрямую.',
    lead: 'Проведём 30-минутную встречу с инженером-консультантом, покажем живые дашборды и оценим сроки пилотного запуска.',
    selectedTopicLabel: 'Выбранное направление:',
    phoneDisplay: '+7 977 555 70 77',
    phoneHref: '+79775557077',
    email: 'Mail@aisinfo.ru',
    hours: 'Пн–Пт 9:00–19:00',
    hoursNote: 'Отвечаем по телефону и почте в течение рабочего дня',
    phoneLabel: 'Телефон',
    emailLabel: 'Электронная почта',
    hoursLabel: 'Режим работы',
    callBtn: 'Позвонить',
    writeBtn: 'Написать письмо',
  },
  footer: {
    tagline: 'Цифровые решения в строительстве',
    links: [
      { href: '#about', label: 'О компании' },
      { href: '#services', label: 'Услуги' },
      { href: '#selector', label: 'Конфигуратор' },
      { href: '#contact', label: 'Контакты' },
    ],
    requisites: {
      company: 'ООО «АИС ИНТЕГРАЦИЯ»',
      inn: 'ИНН 9002018673',
      ogrn: 'ОГРН 1259000001963',
      address: 'Запорожская область, Бердянский м.о., пгт. Андреевка, ул. Труда, д. 31',
      postalAddress: '271108, Запорожская область, г. Бердянск, Восточный проспект, д. 102',
      email: 'mail@aisinfo.ru',
      phone: '+7 977 555 70 77',
    },
  },
}
