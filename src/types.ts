export const CATEGORIES = {
  soil_sample: 'Soil sample',
  stand_count: 'Stand count',
  phytotoxicity: 'Crop injury',
  vigor: 'Vigor and height',
  uav: 'Drone flight',
  canopeo_ndvi: 'Canopeo / NDVI',
  plot_quality: 'Plot quality',
  root_sampling: 'Root sampling',
  disease: 'Disease rating',
  late_season: 'Late season rating',
  harvest: 'Harvest',
  harvest_subsample: 'Harvest subsample',
  other: 'Other task',
} as const
export type Category = keyof typeof CATEGORIES

export const METHODS = {
  foliar: 'Foliar spray',
  in_furrow: 'In-furrow',
  seed_treatment: 'Seed treatment',
  other: 'Other application',
  not_stated: 'Application (method not stated)',
} as const
export type Method = keyof typeof METHODS

/** `skipped` means it could not be done, for example because the field flooded. */
export interface Completion {
  status: 'done' | 'skipped'
  by: string
  date: string // YYYY-MM-DD
  note: string
}
export interface Visit {
  id: string
  when: string
  completion?: Completion
}
export interface Task {
  id: string
  category: Category
  what: string
  quote: string
  source: 'protocol' | 'team'
  visits: Visit[]
}
export interface Product {
  treatment: string
  product: string
  rate: string
  quote: string
}
/** Everything applied to a trial at one stage with one method. */
export interface Application {
  id: string
  method: Method
  stage: string
  products: Product[]
  completion?: Completion
}
export interface Deadline {
  id: string
  what: string
  date: string // as written in the protocol
  quote: string
  completion?: Completion
}
export interface Question {
  id: string
  text: string
  priority: 'must' | 'minor'
  answer: string
}
export interface Trial {
  id: string
  season: number
  code: string // the team's trial number, such as 4_22. Used again each season
  title: string
  topic: string
  company: string
  crop: string
  farm: string
  /** Checked off by the crew once the trial is in the ground. Uses the trial's own id. */
  planting: { id: string; completion?: Completion }
  status: 'review' | 'live'
  cropDestruct: string
  tasks: Task[]
  applications: Application[]
  deadlines: Deadline[]
  questions: Question[]
}
export interface StandardTask {
  id: string
  crop: string // empty means every crop
  category: Category
  what: string
  when: string // separated by semicolons
}
export interface AppData {
  trials: Trial[]
  standards: StandardTask[]
}
