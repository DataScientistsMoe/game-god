import { useContext, useEffect, useRef, useState } from 'react'
import { Check, Languages, RefreshCw } from 'lucide-react'
import type { GameLanguage, LanguageIssue, LanguageState } from '../shared/gameLanguage'
import { api } from './api'
import { LanguageContext } from './i18n/render'
import './gameLanguage.css'

const issues: Record<LanguageIssue, [string, string]> = {
  missing: ['先启动一次游戏，正常退出后刷新。','Launch the game once, quit, then refresh.'],
  unsupported: ['请检查 Steam 安装和游戏版本。','Check the Steam installation and game version.'],
  multiple: ['检测到多个账号或档案，请在游戏内选择后刷新。','Multiple profiles found. Select one in game, then refresh.'],
  invalid: ['无法识别语言设置，未修改。','Unrecognized settings. No changes made.'],
  busy: ['请退出游戏，等待同步完成后刷新。','Quit the game, wait for sync, then refresh.'],
  changed: ['设置已变化，请刷新后重新选择。','Settings changed. Refresh and choose again.'],
  failed: ['无法确认语言设置，请刷新检查。','Could not verify the language. Refresh to check.'],
}

export function GameLanguageSwitch({ id }: { id: string }) {
  const zh = useContext(LanguageContext) === 'zh'
  const [state, setState] = useState<LanguageState>({})
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const sequence = useRef(0)
  const writing = useRef(false)
  const label = zh ? '游戏语言' : 'Game language'

  async function load(language?: GameLanguage) {
    if (writing.current) return
    const number = ++sequence.current
    if (language) {
      writing.current = true
      setSaving(true)
    }
    try {
      const next = await api<LanguageState>(id+'/language', language && { language, revision:state.revision })
      if (sequence.current !== number) return
      setState(next)
      setSaved(!!language && next.current === language)
    } catch {
      if (sequence.current === number) setState({issue:'failed'})
    } finally {
      writing.current = false
      if (sequence.current === number) setSaving(false)
    }
  }

  useEffect(() => {
    const refresh = () => { void load() }
    refresh()
    window.addEventListener('focus', refresh)
    return () => { sequence.current++; window.removeEventListener('focus', refresh) }
  }, [id])

  const issue = state.issue || (state.running ? 'busy' : undefined)
  const hint = issue ? issues[issue][zh ? 0 : 1]
    : saved ? (zh ? '已保存，下次启动生效' : 'Saved for next launch')
    : state.current === 'default' ? (zh ? '游戏默认' : 'Game default')
    : state.current === 'other' ? (zh ? '其他语言' : 'Other language') : ''
  return <div className="gameLocale" role="group" aria-label={label} aria-busy={saving}>
    <span className="localeLabel"><Languages size={15}/>{label}</span>
    <div className="localeChoices">
      {(['zh','en'] as const).map(language => <button key={language} type="button" translate="no"
        lang={language === 'zh' ? 'zh-CN' : 'en'} aria-pressed={state.current === language}
        disabled={!state.revision || !!issue || saving || state.current === language}
        title={zh?'切换游戏文字，下次启动生效':'Change game text on next launch'}
        onClick={() => void load(language)}>{language === 'zh' ? '简体中文' : 'English'}</button>)}
    </div>
    {issue && <button type="button" disabled={saving} className="localeRetry" onClick={() => void load()}
      aria-label={zh?'刷新游戏语言':'Refresh game language'}><RefreshCw size={14}/></button>}
    <span role="status" className="localeHint" data-warning={!!issue}>
      {saved && !issue && <Check size={14}/>}{hint}
    </span>
  </div>
}
