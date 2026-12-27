import { createContext, createElement, useContext, type ReactNode } from 'react'
import { en, type Language } from './index'

export const LanguageContext = createContext<Language>('zh')
type Props = Record<string,unknown>
const textProps = ['aria-label','title','placeholder','alt','aria-description','aria-valuetext']

function translateChild(child:unknown):unknown {
  if (typeof child==='string') return en(child)
  if (!Array.isArray(child)) return child
  return child.map((item,i)=>{
    const translated=translateChild(item)
    if(typeof translated !== 'string' || translated===item) return translated
    if(translated==='changes' && child[i-1]===1) return ' change'
    if(translated==='members' && child[i-1]===1) return ' member'
    // JSX text and a neighboring count often have no separator in Chinese.
    return (i && !/^\s/.test(translated) ? ' ' : '')+translated+
      (i+1<child.length && !/\s$/.test(translated) ? ' ' : '')
  })
}

function Localized({tag,original}:{tag:string,original:Props}) {
  const language=useContext(LanguageContext)
  if(language==='zh') return createElement(tag,original)
  const props={...original}
  for(const key of textProps) if(typeof props[key]==='string') props[key]=en(props[key])
  if(tag==='option' && props.value===undefined && typeof props.children==='string') props.value=props.children
  props.children=translateChild(props.children) as ReactNode
  return createElement(tag,props)
}

function hasText(v:unknown):boolean {
  return typeof v==='string' ? /[\u3400-\u9fff]/.test(v) : Array.isArray(v) && v.some(hasText)
}

// Translate only the presentation of native elements. Component parameters,
// controlled values, event handlers, save data and API payloads keep their original types.
export function localize<T extends (...args:any[])=>any>(factory:T):T {
  return ((type:unknown,props:Props,...rest:unknown[])=>{
    if(typeof type==='string' && props && props.translate!=='no' &&
      (hasText(props.children) || textProps.some(key=>hasText(props[key])))) {
      return factory(Localized,{tag:type,original:props},...rest)
    }
    return factory(type,props,...rest)
  }) as T
}
