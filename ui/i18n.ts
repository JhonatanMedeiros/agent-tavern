const en = {
  guild: 'The Guild',
  empty: 'The tavern is empty. Start an agent in this workspace.',
  demo: 'Show a demo',
  leaveDemo: 'Leave the demo',
  diary: (name: string) => `${name}'s diary`,
  noDiary: 'Nothing written yet.',
  level: 'lv',
  mood: { adventure: 'on a quest', help: 'needs you', rest: 'resting' },
  bubble: { adventure: '⚔ working', help: '! I need you', rest: 'zzz' },
  entry: {
    adventure: (quest: string) => `Set out: ${quest}`,
    help: (quest: string) => `Asked for your help: ${quest}`,
    rest: (quest: string) => `Back at the tavern: ${quest}`
  },
  unnamed: 'an unnamed quest',
  classes: { mage: 'Mage', smith: 'Smith', ranger: 'Ranger', knight: 'Knight', healer: 'Healer', rogue: 'Rogue' },
  error: 'Orca did not answer'
}

const pt: typeof en = {
  guild: 'A Guilda',
  empty: 'A taverna está vazia. Inicie um agente neste workspace.',
  demo: 'Ver demonstração',
  leaveDemo: 'Sair da demonstração',
  diary: (name) => `Diário de ${name}`,
  noDiary: 'Nada escrito ainda.',
  level: 'nv',
  mood: { adventure: 'em aventura', help: 'precisa de você', rest: 'descansando' },
  bubble: { adventure: '⚔ trabalhando', help: '! preciso de você', rest: 'zzz' },
  entry: {
    adventure: (quest) => `Partiu: ${quest}`,
    help: (quest) => `Pediu sua ajuda: ${quest}`,
    rest: (quest) => `Voltou à taverna: ${quest}`
  },
  unnamed: 'missão sem nome',
  classes: { mage: 'Mago', smith: 'Ferreiro', ranger: 'Batedor', knight: 'Cavaleiro', healer: 'Curandeiro', rogue: 'Ladino' },
  error: 'O Orca não respondeu'
}

export const strings = (locale: string) => (locale.toLowerCase().startsWith('pt') ? pt : en)
