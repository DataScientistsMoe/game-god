import {ChevronRight} from 'lucide-react'
import {specialAvailable,type BalatroTable,type Pair,type SpecialDeck} from '../shared/workshop'

type Effect={name:Pair; description:Pair; result:Pair; cards:string[]}
export const effects:Record<SpecialDeck,Effect>={
 hearts:{
   name:['玻璃同花','Glass Hearts'],cards:['♥','♥','♥','♥','♥'],
   description:['整副变红桃玻璃牌。六六大顺提高碎牌率，血石、未断选票和玻璃小丑放大得分。','All Hearts, all Glass. Oops! All 6s, Bloodstone, Hanging Chad and Glass Joker boost scoring and breakage.'],
   result:['每手选 5 张红桃。计分时可能碎牌，留意剩余牌数。','Play five Hearts. Scoring cards can shatter, so watch the deck count.']
 },
 rainbow:{
   name:['万能同花','Wild Flush'],cards:['♣','♦','♥','♠','★'],
   description:['整副变万能牌。四指、捷径、部落、秩序，同花和顺子都能吃到加成。','All Wild Cards with Four Fingers, Shortcut, The Tribe and The Order for flushes and straights.'],
   result:['挑 5 张点数分散的牌，出牌前确认显示「同花」。顺同花另算。','Pick five widely spaced ranks. Check the preview for Flush, not Straight Flush.']
 },
 soul:{
   name:['传奇召唤','Legendary summon'],cards:['✧'],
   description:['补一张「灵魂」，预留小丑槽。已有灵魂就直接用。','Get The Soul and room for a Joker. Reuses an existing Soul.'],
   result:['回到游戏使用「灵魂」，由游戏抽取传奇小丑。','Use The Soul in game to summon a random Legendary Joker.']
 },
 relay:{
   name:['金注接力','Gold Stake relay'],cards:['★'],
   description:['非种子、非挑战的金注局，补到 5 张还缺金标的小丑。保留它们赢到最后。','In an unseeded Gold Stake run, fill up to five Jokers still missing gold. Keep them through the win.'],
   result:['保留这组小丑赢下金注，下局再补下一组。','Win with these Jokers on Gold Stake, then pick the next group next run.']
 },
 wild:{
   name:['五张万能','Five Wild Cards'],cards:['2','5','8','J','K'],
   description:['改 5 张手牌的点数和强化并选中，优先用已选牌。','Change ranks and enhancements on five cards and highlight them, prioritizing selected cards.'],
   result:['确认牌型为同花后出牌。','Check for Flush before playing.']
 },
 glass:{
   name:['双玻璃','Glass pair'],cards:['Q','Q'],
   description:['把 2 张手牌变成玻璃 Q 并选中，优先用已选牌。两张均正常计分时碎裂。','Turn two cards into highlighted Glass Queens, prioritizing selected cards. Both break when scored without debuffs.'],
   result:['打出选中的一对 Q，注意盲注的削弱效果。','Play the highlighted Queens. Watch for blind debuffs.']
 },
 tiny:{
   name:['直接精简到 20 张','Trim to 20'],cards:['20'],
   description:['保留手牌，从弃牌堆和抽牌堆优先移除普通牌。搭配侵蚀、半张小丑和老千小丑。','Keep your hand and cut plain cards first from discard and draw piles. Adds Erosion, Half Joker and Card Sharp.'],
   result:['已保留 20 张。试试连续打高牌或对子。','20 cards left. Try repeating High Card or Pair.']
 },
 gold:{
   name:['补齐金色标贴','Fill gold stickers'],cards:['★'],
   description:['写入当前档案。为缺标的小丑逐张补 1 次金注胜场，保留已有记录。','Updates this profile. Adds one Gold Stake win per missing Joker without overwriting existing wins.'],
   result:['已核对金注记录。重新打开图鉴查看已发现的小丑。','Gold wins verified. Reopen the collection to view discovered Jokers.']
 },
}

type Props={table?:BalatroTable;busy:boolean;t:(p:Pair)=>string;choose:(k:SpecialDeck)=>void}
export function SpecialDecks({table,busy,t,choose}:Props){
 const deck=table?.deck||0
 function card(key:SpecialDeck){
   const effect=effects[key]
   const available=table&&specialAvailable(table,key)
   return <button type="button" className={'wkEffect '+key} disabled={busy||!available} onClick={()=>choose(key)}>
     <span className="wkMini" aria-hidden>{effect.cards.map((c,i)=><i key={i}>{c}</i>)}</span>
     <strong>{t(effect.name)}<ChevronRight size={16}/></strong>
     <small>{t(effect.description)}</small>
     {key==='hearts'&&deck>0&&<b>{deck<=20?t(['已到 20 张以内','At or below 20']):t(['再碎 '+(deck-20)+' 张到 20 张',(deck-20)+' more to reach 20'])}</b>}
     {key==='relay'&&table&&<b>{t(['金标','Gold'])} {table.gold} / {table.jokers}</b>}
   </button>
 }
 return <>
   <div className="wkSpecial">{card('hearts')}{card('rainbow')}{card('soul')}{card('relay')}</div>
   <details className="wkShortcuts">
     <summary>{t(['单手配牌与直接修改','Single hands & direct edits'])}</summary>
     <div className="wkSpecial">{card('wild')}{card('glass')}{card('tiny')}{card('gold')}</div>
   </details>
 </>
}
