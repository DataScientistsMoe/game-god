export type GameLanguage = 'zh' | 'en'
export type LanguageChoice = GameLanguage | 'default' | 'other'
export type LanguageIssue = 'missing' | 'unsupported' | 'multiple' | 'invalid' | 'busy' | 'changed' | 'failed'
export type LanguageState = {
  current?: LanguageChoice
  revision?: string
  running?: boolean
  issue?: LanguageIssue
}
export type LanguageChange = { language: GameLanguage; revision: string }
