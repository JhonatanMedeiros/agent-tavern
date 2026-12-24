import type { MonsterId } from './rpg.ts'
import type { RegionId } from './world.ts'

// Each region has its own breed of the four monsters.
type Breed = Record<MonsterId, string>

const enFoes: Record<RegionId, Breed> = {
  forest: { slime: 'Slime', goblin: 'Goblin', golem: 'Stone Golem', dragon: 'Red Dragon' },
  mine: { slime: 'Ore Slime', goblin: 'Kobold', golem: 'Crystal Golem', dragon: 'Cave Wyrm' },
  tower: { slime: 'Arcane Ooze', goblin: 'Imp', golem: 'Rune Golem', dragon: 'Star Drake' },
  ruins: { slime: 'Dust Jelly', goblin: 'Tomb Robber', golem: 'Ancient Guardian', dragon: 'Bone Drake' },
  swamp: { slime: 'Bog Slime', goblin: 'Marsh Goblin', golem: 'Mud Golem', dragon: 'Swamp Wyvern' }
}

// Portuguese names each monster with its article.
const ptFoes: Record<RegionId, Breed> = {
  forest: { slime: 'a Gosma', goblin: 'o Goblin', golem: 'o Golem de Pedra', dragon: 'o Dragão Vermelho' },
  mine: { slime: 'a Gosma de Minério', goblin: 'o Kobold', golem: 'o Golem de Cristal', dragon: 'a Serpe das Cavernas' },
  tower: { slime: 'o Lodo Arcano', goblin: 'o Diabrete', golem: 'o Golem Rúnico', dragon: 'o Draco Estelar' },
  ruins: { slime: 'a Geleia de Pó', goblin: 'o Ladrão de Tumbas', golem: 'o Guardião Antigo', dragon: 'o Draco de Ossos' },
  swamp: { slime: 'a Gosma do Brejo', goblin: 'o Goblin do Pântano', golem: 'o Golem de Lama', dragon: 'a Serpe do Pântano' }
}

function span(ms: number, now: string): string {
  const minutes = Math.floor(ms / 60_000)
  if (minutes < 1) return now
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  return hours < 24 ? `${hours} h` : `${Math.floor(hours / 24)} d`
}

// The lord of each region, met by a task long enough.
const enBosses: Record<RegionId, string> = {
  forest: 'Treant King', mine: 'Forge Titan', tower: 'Archlich', ruins: 'Bone Pharaoh', swamp: 'Hydra'
}
const ptBosses: Record<RegionId, string> = {
  forest: 'o Rei Ent', mine: 'o Titã da Forja', tower: 'o Arquilich', ruins: 'o Faraó de Ossos', swamp: 'a Hidra'
}

const en = {
  guild: 'The Guild',
  tabs: { hall: '🍺 Guild', hero: '🧝 Hero', shop: '🛒 Shop', board: '📜 Board' },
  settings: 'Settings',
  places: { hall: 'Hall', map: 'Map' },
  groups: { help: 'Need you', adventure: 'On a quest', rest: 'Resting' },
  offStage: (count: number) => `+${count} in the list`,
  /** How long something has lasted, in the largest unit that fits. */
  time: (ms: number) => span(ms, 'now'),
  moved: '⭐ The guild has moved up!',
  halls: { hut: 'The hut', tavern: 'Welcome to the tavern', noble: 'Welcome to the noble hall' },
  noTask: 'No task right now',
  goShort: 'Go',
  edit: 'Change name and class',
  gear: 'Gear',
  skills: 'Skills',
  automatic: 'automatic',
  nothingFits: (slot: string) => `Nothing in the backpack fits here: ${slot}.`,
  fitsIn: (slot: string) => `Fits in: ${slot}`,
  showAll: 'Show everything',
  toShop: 'See the shop',
  owned: (count: number) => `you have ${count}`,
  short: (gold: number) => `${gold} 🪙 short`,
  sound: 'Sounds',
  regions: { tavern: 'Tavern', forest: 'Forest', mine: 'Mine', tower: 'Tower', ruins: 'Ruins', swamp: 'Swamp' },
  resting: (count: number) => `${count} resting`,
  locked: (level: number) => `🔒 level ${level}`,
  fighting: 'in battle',
  free: 'quiet',
  learns: (level: number) => `level ${level}`,
  uses: ['editing files', 'reading and searching', 'running commands', ''],
  beat: (name: string, monster: string) => `${name} beat the ${monster}!`,
  found: (item: string) => `Found: ${item}`,
  levelUp: (level: number) => `⭐ Level ${level}!`,
  learned: (skill: string) => `New skill: ${skill}`,
  soundOn: 'Turn sounds on',
  soundOff: 'Turn sounds off',
  foe: (region: RegionId = 'forest', monster: MonsterId, boss?: boolean) =>
    boss ? `👑 ${enBosses[region]}` : enFoes[region][monster],
  theFoe: (region: RegionId = 'forest', monster: MonsterId, boss?: boolean) =>
    boss ? `👑 ${enBosses[region]}` : enFoes[region][monster],
  onlyFor: (heroClass: string) => `${heroClass} only`,
  dailyTitle: "Today's missions",
  achievementsTitle: 'Achievements',
  missions: { wins: 'Finish 5 tasks', minutes: 'Work for 30 minutes', heroes: 'Win with 2 different heroes' },
  achievements: {
    first: ['First blood', 'Win a fight'], veteran: ['Veteran guild', 'Win 25 fights'], legend: ['Living legend', 'Win 100 fights'],
    boss: ['Giant slayer', 'Beat a boss with a 20 minute task'], dragon: ['Dragon slayer', 'Beat a dragon'],
    adept: ['Adept', 'Take a hero to level 4'], master: ['Master', 'Take a hero to level 8'],
    company: ['Full company', 'Win with 4 heroes'], collector: ['Collector', 'Own 5 different items'],
    rich: ['Deep coffers', 'Earn 1000 gold from fights']
  },
  heroName: 'Name',
  heroClassLabel: 'Class',
  save: 'Save',
  deeds: 'Deeds',
  history: 'History',
  stat: {
    quests: (n: number) => `Tasks finished: ${n}`,
    gold: (n: number) => `Gold won: ${n}`,
    worked: (n: number) => `Time working: ${n} min`,
    bosses: (n: number) => `Bosses beaten: ${n}`,
    dragons: (n: number) => `Dragons beaten: ${n}`
  },
  copiesTitle: 'Safety copies',
  copies: { daily: 'Start of the day', reset: 'Before erasing', earlier: 'Before an earlier erase', restore: 'Before the last restore', upgrade: 'Before the update' },
  copyAbout: (when: string, heroes: number, gold: number) => `${when} · ${heroes} heroes · ${gold} 🪙`,
  restore: 'Restore',
  restoreConfirm: 'Click again to restore',
  reset: 'Erase all progress',
  resetConfirm: 'Click again to erase everything',
  resetHint: 'Removes every hero, level, item, gold and diary. A safety copy is kept.',
  fightLog: 'Victories',
  noWins: 'No victories yet. One comes each time this agent finishes a task.',
  noFight: (name: string) => `${name} is not fighting right now.`,
  won: (monster: string, gold: number, item: string | null, potion: boolean) =>
    `Beat the ${monster}: +${gold} gold${potion ? ' (potion used)' : ''}${item ? `, found ${item}` : ''}`,
  items: { sword: 'Iron sword', bow: 'Hunting bow', hammer: 'War hammer', staff: 'Old staff', boots: 'Leather boots',
    helmet: 'Iron helmet', armor: 'Leather armor', ring: 'Ruby ring', book: 'Grimoire', hp: 'Health potion',
    archstaff: 'Archmage staff', anvil: 'Anvil breaker', windbow: 'Wind bow', oathblade: 'Oath blade', psalter: 'Holy psalter', signet: 'Shadow signet',
    rabbit: 'Courier rabbit', cat: 'Tavern cat', owl: 'Wise owl', fox: 'Clever fox', wolf: 'Wolf pup', drake: 'Baby dragon' },
  company: 'Follows its hero',
  slots: { head: 'Head', body: 'Body', weapon: 'Weapon', feet: 'Feet', ring: 'Ring', book: 'Book', pet: 'Pet' },
  attack: 'attack', defense: 'defense', luck: 'luck', gold: 'gold',
  potion: 'Used on the next victory: +50% gold',
  backpack: 'Guild backpack',
  emptyBag: 'Empty. Buy something or win a fight.',
  bagHint: 'Click an item to give it to this hero.',
  takeOff: 'take off',
  shop: 'Tavern shop',
  sections: { gear: 'Gear', relics: 'Relics', pets: 'Pets', decor: 'Decorations' },
  finished: (n: number) => `✓ ${n} unlocked — click to see`,
  decor: { rug: 'Red rug', plant: 'Potted fern', trophy: 'Golden trophy', suit: 'Suit of armor', aquarium: 'Aquarium', dog: 'Tavern dog' },
  inTavern: '✓ placed',
  empty: 'The tavern is empty. Start an agent in any workspace.',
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
  questIn: (region: string) => `Quest: ${region}`,
  classes: { mage: 'Mage', smith: 'Smith', ranger: 'Ranger', knight: 'Knight', healer: 'Healer', rogue: 'Rogue' },
  error: 'Orca did not answer',
  go: 'Go to terminal',
  goWorkspace: 'Go to workspace',
  goFailed: 'Orca could not show that agent',
  truncated: 'Showing only part of your workspaces.',
  activity: { read: '📖 reading', forge: '🔨 forging', run: '⚔ fighting bugs', search: '🔭 exploring', other: '✨ casting' }
}

const pt: typeof en = {
  guild: 'A Guilda',
  tabs: { hall: '🍺 Guilda', hero: '🧝 Herói', shop: '🛒 Loja', board: '📜 Mural' },
  settings: 'Ajustes',
  places: { hall: 'Salão', map: 'Mapa' },
  groups: { help: 'Precisam de você', adventure: 'Em aventura', rest: 'Descansando' },
  offStage: (count) => `+${count} na lista`,
  time: (ms) => span(ms, 'agora'),
  moved: '⭐ A guilda subiu de vida!',
  halls: { hut: 'A cabana', tavern: 'Bem-vindos à taverna', noble: 'Bem-vindos ao salão nobre' },
  noTask: 'Sem tarefa agora',
  goShort: 'Ir',
  edit: 'Mudar nome e classe',
  gear: 'Equipamento',
  skills: 'Habilidades',
  automatic: 'automáticas',
  nothingFits: (slot) => `Nada na mochila serve aqui: ${slot}.`,
  fitsIn: (slot) => `Serve em: ${slot}`,
  showAll: 'Mostrar tudo',
  toShop: 'Ver a loja',
  owned: (count) => `você tem ${count}`,
  short: (gold) => `faltam ${gold} 🪙`,
  sound: 'Sons',
  regions: { tavern: 'Taverna', forest: 'Floresta', mine: 'Mina', tower: 'Torre', ruins: 'Ruínas', swamp: 'Pântano' },
  resting: (count) => `${count} descansando`,
  locked: (level) => `🔒 nível ${level}`,
  fighting: 'em combate',
  free: 'tranquilo',
  learns: (level) => `nível ${level}`,
  uses: ['editar arquivos', 'ler e buscar', 'rodar comandos', ''],
  beat: (name, monster) => `${name} venceu ${monster}!`,
  found: (item) => `Achou: ${item}`,
  levelUp: (level) => `⭐ Nível ${level}!`,
  learned: (skill) => `Nova habilidade: ${skill}`,
  soundOn: 'Ligar os sons',
  soundOff: 'Desligar os sons',
  foe: (region = 'forest', monster, boss) => boss ? `👑 ${ptBosses[region].slice(2)}` : ptFoes[region][monster].slice(2),
  theFoe: (region = 'forest', monster, boss) =>
    boss ? ptBosses[region].replace(' ', ' 👑 ') : ptFoes[region][monster],
  onlyFor: (heroClass) => `só ${heroClass}`,
  dailyTitle: 'Missões de hoje',
  achievementsTitle: 'Conquistas',
  missions: { wins: 'Termine 5 tarefas', minutes: 'Trabalhe 30 minutos', heroes: 'Vença com 2 heróis diferentes' },
  achievements: {
    first: ['Primeiro sangue', 'Vença uma luta'], veteran: ['Guilda veterana', 'Vença 25 lutas'], legend: ['Lenda viva', 'Vença 100 lutas'],
    boss: ['Mata-gigantes', 'Vença um chefe com uma tarefa de 20 minutos'], dragon: ['Mata-dragões', 'Vença um dragão'],
    adept: ['Adepto', 'Leve um herói ao nível 4'], master: ['Mestre', 'Leve um herói ao nível 8'],
    company: ['Companhia completa', 'Vença com 4 heróis'], collector: ['Colecionador', 'Tenha 5 itens diferentes'],
    rich: ['Cofres cheios', 'Ganhe 1000 de ouro em lutas']
  },
  heroName: 'Nome',
  heroClassLabel: 'Classe',
  save: 'Salvar',
  deeds: 'Feitos',
  history: 'Histórico',
  stat: {
    quests: (n) => `Tarefas concluídas: ${n}`,
    gold: (n) => `Ouro ganho: ${n}`,
    worked: (n) => `Tempo trabalhando: ${n} min`,
    bosses: (n) => `Chefes vencidos: ${n}`,
    dragons: (n) => `Dragões vencidos: ${n}`
  },
  copiesTitle: 'Cópias de segurança',
  copies: { daily: 'Começo do dia', reset: 'Antes de zerar', earlier: 'Antes de zerar (anterior)', restore: 'Antes da última restauração', upgrade: 'Antes da atualização' },
  copyAbout: (when, heroes, gold) => `${when} · ${heroes} heróis · ${gold} 🪙`,
  restore: 'Restaurar',
  restoreConfirm: 'Clique de novo para restaurar',
  reset: 'Zerar todo o progresso',
  resetConfirm: 'Clique de novo para apagar tudo',
  resetHint: 'Remove todos os heróis, níveis, itens, ouro e diários. Uma cópia de segurança fica guardada.',
  fightLog: 'Vitórias',
  noWins: 'Nenhuma vitória ainda. Vem uma a cada tarefa que este agente terminar.',
  noFight: (name) => `${name} não está lutando agora.`,
  won: (monster, gold, item, potion) =>
    `Venceu ${monster}: +${gold} de ouro${potion ? ' (usou poção)' : ''}${item ? `, achou ${item}` : ''}`,
  items: { sword: 'Espada de ferro', bow: 'Arco de caça', hammer: 'Martelo de guerra', staff: 'Cajado antigo',
    boots: 'Botas de couro', helmet: 'Elmo de ferro', armor: 'Armadura de couro', ring: 'Anel de rubi', book: 'Grimório',
    hp: 'Poção de vida',
    archstaff: 'Cajado do arquimago', anvil: 'Quebra-bigornas', windbow: 'Arco dos ventos', oathblade: 'Lâmina do juramento', psalter: 'Saltério sagrado', signet: 'Sinete das sombras',
    rabbit: 'Coelho mensageiro', cat: 'Gato da taverna', owl: 'Coruja sábia', fox: 'Raposa esperta', wolf: 'Filhote de lobo', drake: 'Dragãozinho' },
  company: 'Segue seu herói',
  slots: { head: 'Cabeça', body: 'Corpo', weapon: 'Arma', feet: 'Pés', ring: 'Anel', book: 'Livro', pet: 'Pet' },
  attack: 'ataque', defense: 'defesa', luck: 'sorte', gold: 'ouro',
  potion: 'Usada na próxima vitória: +50% de ouro',
  backpack: 'Mochila da guilda',
  emptyBag: 'Vazia. Compre algo ou vença uma luta.',
  bagHint: 'Clique num item para dar a este herói.',
  takeOff: 'tirar',
  shop: 'Loja da taverna',
  sections: { gear: 'Equipamentos', relics: 'Relíquias', pets: 'Mascotes', decor: 'Decorações' },
  finished: (n) => `✓ ${n} concluídas — clique para ver`,
  decor: { rug: 'Tapete vermelho', plant: 'Samambaia', trophy: 'Troféu dourado', suit: 'Armadura de enfeite', aquarium: 'Aquário', dog: 'Cachorro da taverna' },
  inTavern: '✓ colocado',
  empty: 'A taverna está vazia. Inicie um agente em qualquer workspace.',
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
  questIn: (region) => `Missão: ${region}`,
  classes: { mage: 'Mago', smith: 'Ferreiro', ranger: 'Batedor', knight: 'Cavaleiro', healer: 'Curandeiro', rogue: 'Ladino' },
  error: 'O Orca não respondeu',
  go: 'Ir para o terminal',
  goWorkspace: 'Ir para o workspace',
  goFailed: 'O Orca não conseguiu mostrar esse agente',
  truncated: 'Mostrando só parte dos seus workspaces.',
  activity: { read: '📖 lendo', forge: '🔨 forjando', run: '⚔ combatendo bugs', search: '🔭 explorando', other: '✨ conjurando' }
}

export const strings = (locale: string) => (locale.toLowerCase().startsWith('pt') ? pt : en)
