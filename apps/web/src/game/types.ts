export type Role = 'crewmate' | 'impostor';
export type Phase = 'lobby' | 'play' | 'meeting' | 'over';
export type SabotageType = 'lights' | 'reactor' | 'o2' | 'comms';
export type TaskCategory = 'common' | 'long' | 'short';

export interface MapArea {
  id: string;
  name: string;
  kind: 'room' | 'corridor';
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MapPoint {
  x: number;
  y: number;
}

export interface MapTask {
  id: string;
  name: string;
  kind: string;
  category: TaskCategory;
  room: string;
  visual?: boolean;
  x: number;
  y: number;
}

export interface MapSabotage {
  type: SabotageType;
  name: string;
  critical: boolean;
  seconds: number;
  fixes: { id: string; label: string; x: number; y: number }[];
}

export interface GameMap {
  name: string;
  width: number;
  height: number;
  emergency: MapPoint;
  admin: MapPoint;
  vitals: MapPoint;
  areas: MapArea[];
  spawns: MapPoint[];
  tasks: MapTask[];
  vents: { id: string; points: MapPoint[] }[];
  sabotages: MapSabotage[];
}

export interface TaskView {
  id: string;
  name: string;
  kind: string;
  category: TaskCategory;
  room: string;
  x: number;
  y: number;
  done: boolean;
  fake?: boolean;
  visual?: boolean;
}

export interface PlayerView {
  id: string;
  name: string;
  color: string;
  x: number;
  y: number;
  dead: boolean;
  imp: boolean;
  bot: boolean;
}

export interface BodyView {
  id: string;
  color: string;
  x: number;
  y: number;
}

export interface ChatLine {
  from: string;
  color: string;
  text: string;
  dead: boolean;
}

export interface FixView {
  id: string;
  label: string;
  x: number;
  y: number;
  engaged: boolean;
}

export interface SabotageView {
  type: SabotageType;
  name: string;
  critical: boolean;
  endsIn: number;
  fixes: FixView[];
}

export interface Settings {
  impostors: number;
  confirmEjects: boolean;
  emergencyMeetings: number;
  emergencyCooldown: number;
  discussionTime: number;
  votingTime: number;
  playerSpeed: number;
  crewVision: number;
  impostorVision: number;
  killCooldown: number;
  killDistance: 'short' | 'medium' | 'long';
  taskBarUpdates: 'always' | 'meetings' | 'never';
  visualTasks: boolean;
  commonTasks: number;
  longTasks: number;
  shortTasks: number;
  anonymousVotes: boolean;
}

export interface MeetingView {
  reporter: string;
  victim: string;
  emergency: boolean;
  voting: boolean;
  endsIn: number;
  voted: string[];
  votes: Record<string, string> | null;
  anonymous: boolean;
  chat: ChatLine[];
}

export interface AdminRoom {
  id: string;
  name: string;
  count: number;
}

export interface VitalsView {
  id: string;
  name: string;
  color: string;
  dead: boolean;
}

export interface Snapshot {
  t: 'snap';
  tick: number;
  phase: Phase;
  you: {
    id: string;
    name: string;
    color: string;
    role: Role;
    dead: boolean;
    host: boolean;
    killCd: number;
    sabCd: number;
    ventCd: number;
    inVent: boolean;
    vent: number;
    emergencyReady: boolean;
    tasks: TaskView[];
  };
  settings: Settings;
  players: PlayerView[];
  bodies: BodyView[];
  alive: string[];
  sabotage: SabotageView | null;
  lightsOut: boolean;
  comms: boolean;
  taskBar: { done: number; total: number; hidden: boolean };
  emergency: { x: number; y: number; left: number; cooldown: number };
  admin: AdminRoom[];
  vitals: VitalsView[] | null;
  meeting: MeetingView | null;
  result: { winner: 'crew' | 'impostor'; reason: string } | null;
  lastEject: { name: string; color: string; wasImpostor: boolean | null } | null;
}

export interface LobbyPlayer {
  id: string;
  name: string;
  color: string;
  host: boolean;
  bot: boolean;
  dead: boolean;
}

export interface Lobby {
  t: 'lobby';
  code: string;
  host: string;
  phase: Phase;
  fillBots: boolean;
  canStart: boolean;
  players: LobbyPlayer[];
  settings: Settings;
  max: number;
  min: number;
}

export const DEFAULT_SETTINGS: Settings = {
  impostors: 0,
  confirmEjects: true,
  emergencyMeetings: 1,
  emergencyCooldown: 15,
  discussionTime: 30,
  votingTime: 60,
  playerSpeed: 1,
  crewVision: 1,
  impostorVision: 1,
  killCooldown: 25,
  killDistance: 'medium',
  taskBarUpdates: 'always',
  visualTasks: true,
  commonTasks: 1,
  longTasks: 1,
  shortTasks: 2,
  anonymousVotes: false,
};

export const COLORS: Record<string, string> = {
  red: '#f04a53',
  blue: '#3b82f6',
  green: '#2fa66a',
  pink: '#ef82c6',
  orange: '#f08a3c',
  yellow: '#f2d64b',
  black: '#2b3240',
  white: '#e8eefb',
  purple: '#9a6cf0',
  cyan: '#41c7d9',
  lime: '#9ad24a',
  brown: '#9a6b45',
};

export const DARK_COLORS: Record<string, string> = {
  red: '#a72c34',
  blue: '#2456a8',
  green: '#1c6f46',
  pink: '#a84e86',
  orange: '#a85a22',
  yellow: '#a8901f',
  black: '#151a22',
  white: '#9aa6b8',
  purple: '#623fa8',
  cyan: '#257f8c',
  lime: '#63902a',
  brown: '#62422a',
};

export const QUICK_CHAT = [
  'Where were you?',
  'I was doing tasks.',
  'I saw them vent.',
  'I saw them near the body.',
  'I was with them.',
  'Vote them.',
  'Skip.',
  'Not me.',
  'Where was the body?',
  'Who has cams?',
  'Follow me.',
  'Someone come with me.',
];

export const TASK_CATEGORY_COLORS: Record<TaskCategory, string> = {
  common: '#7fd0ff',
  long: '#ff9d5c',
  short: '#9be89b',
};
