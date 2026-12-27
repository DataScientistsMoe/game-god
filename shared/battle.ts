export interface BattleState {
  run: string
  ack: string
  flags: number
  speed: number
  fighting: boolean
}
export const speeds=[0,1,2,4,9]
export const battleOptions=['我方锁血','无限耐力','一击致命','金币消费返还']

export function validSettings(flags:number,speed:number) {
  return Number.isInteger(flags) && flags>=0 && flags<=15 && speeds.includes(speed)
}
