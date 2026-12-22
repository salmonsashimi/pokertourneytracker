import blindStructuresJson from './data/blindStructures.json'

export type BlindLevel =
  | {
      kind: 'level'
      smallBlind: string
      bigBlind: string
      ante?: string
    }
  | {
      kind: 'break'
    }

export type BlindStructure = {
  id: string
  name: string
  levels: BlindLevel[]
}

export const blindStructures: BlindStructure[] = blindStructuresJson.map((structure) => ({
  id: structure.id,
  name: structure.name,
  levels: structure.levels.map((level): BlindLevel => {
    if (level.kind === 'break') return { kind: 'break' }
    if (level.kind !== 'level' || !('smallBlind' in level) || !('bigBlind' in level)) {
      throw new Error(`Blind level in "${structure.name}" must include both blind values.`)
    }
    return {
      kind: 'level',
      smallBlind: String(level.smallBlind),
      bigBlind: String(level.bigBlind),
      ...('ante' in level ? { ante: String(level.ante) } : {}),
    }
  }),
}))

export function getBlindLevelNumber(levels: BlindLevel[], index: number) {
  return levels.slice(0, index + 1).filter((level) => level.kind === 'level').length
}
