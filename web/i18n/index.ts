import english from './en.json'

export type Language = 'zh' | 'en'
export const initialLanguage = ():Language => {
  const saved = localStorage.getItem('gamegod.language')
  return saved === 'en' || saved === 'zh' ? saved : navigator.language.startsWith('zh') ? 'zh' : 'en'
}

const hasHan = /[\u3400-\u9fff]/
const normalize = (s:string) => s.trim().replace(/\s+/g,' ')
const terms = new Map<string,string>()
const templates: [RegExp, string][] = []
const phrases = new Map<string,string[]>()
for (const [key, value] of Object.entries(english)) {
  if (key.includes('{1}')) {
    const parts = key.split(/\{\d+\}/).map(part=>part.replace(/[.*+?^$()|[\]\\]/g,'\\$&'))
    templates.push([new RegExp('^'+parts.join('(.{1,160}?)')+'$'),value])
    continue
  }
  terms.set(key,value)
  // Only match multi-character terms inside composite labels. Leave unrecognized names intact.
  if (key.length < 2) continue
  const group = phrases.get(key[0]) ?? []
  group.push(key)
  phrases.set(key[0],group)
}
for (const group of phrases.values()) group.sort((a,b)=>b.length-a.length)

function composite(label:string) {
  let result=''
  for(let i=0;i<label.length;){
    const match=phrases.get(label[i])?.find(word=>label.startsWith(word,i))
    if(match){
      result+=' '+terms.get(match)+' '
      i+=match.length
    } else result+=label[i++]
  }
  return result.replace(/\s*、\s*/g,', ').replace(/\s*：\s*/g,': ').replace(/(\d[\d,.]*)\s*([心项人名级格天件层个枚点种晚万])/g,
    (_,amount,unit)=>amount+' '+(terms.get(unit)??unit)).replace(/[，。：“”「」]/g,c=>({'，':', ','。':'. ','：':': ','“':'“','”':'”','「':'“','」':'”'}[c] ?? c))
    .replace(/\s+([.,])/g,'$1').replace(/\s+/g,' ').trim()
}

export function en(text:string) {
  if (!hasHan.test(text)) return text
  const key=normalize(text)
  let result=terms.get(key)
  if(!result && key.length < 512){
    for(const [pattern,format] of templates){
      const m=pattern.exec(key)
      if(!m) continue
      result=format.replace(/\$(\d+)/g,(_,i)=>terms.get(m[i]) ?? m[i])
      break
    }
  }
  // Preserve surrounding whitespace in JSX text nodes.
  return text.replace(text.trim(),()=>result ?? composite(key))
}

// Keep untranslated search terms alongside their visible English equivalents.
export const searchable = (value:string) => value+' '+en(value)
export { createElement } from 'react'
