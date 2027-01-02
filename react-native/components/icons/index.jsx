import {AlertIcon} from './alert';
import {CarIcon} from './car';
import {CheckDoubleIcon} from './checkDouble';
import {CheckIcon} from './check';
import {ChevronDown} from './chevronDown';
import {ChevronLeft} from './chevronLeft';
import {ChevronRight} from './chevronRight';
import {ChevronTop} from './chevronTop';
import {ClockIcon} from './clock';
import {CodeIcon} from './code';
import {CrossIcon} from './cross';
import {FilesIcon} from './files';
import {GithubIcon} from './github';
import {HeartIcon} from './heart';
import {HeartOutlineIcon} from './heartOutline';
import {HomeIcon} from './home';
import {LastIcon} from './last';
import {LightsIcon} from './lights';
import {NextIcon} from './next';
import {OverviewIcon} from './overview';
import {PaperclipIcon} from './paperclip';
import {PatheIcon} from './pathe';
import {PauseIcon} from './pause';
import {PlayIcon} from './play';
import {PlusIcon} from './plus';
import React from 'react';
import {RepeatIcon} from './repeat';
import {SearchIcon} from './search';
import {SendIcon} from './send';
import {SlackIcon} from './slack';
import {SongsIcon} from './songs';
import {SpeakerIcon} from './speaker';
import {StatsIcon} from './stats';
import {WEATHER_ICONS} from './weather';
import {WhatsappIcon} from './whatsapp';
import {WorkIcon} from './work';
import {LogoIcon} from './logo';

export {WeatherIcon} from './weather';

// Keyed by the `path` of each entry in Config::CONFIG (app/models/config.rb),
// which is what the sidebar rows are identified by. An entry without an icon
// renders nothing rather than a placeholder, so adding a mailbox server-side
// doesn't break the client.
const ICONS = {
  home: HomeIcon,
  work: WorkIcon,
  github: GithubIcon,
  git: GithubIcon,
  pathe: PatheIcon,
  code: CodeIcon,
  songs: SongsIcon,
  overview: OverviewIcon,
  whatsapp: WhatsappIcon,
  slack: SlackIcon,
  lights: LightsIcon,
  driving: CarIcon,
  cross: CrossIcon,
  'chevron-left': ChevronLeft,
  'chevron-right': ChevronRight,
  'chevron-top': ChevronTop,
  'chevron-down': ChevronDown,
  files: FilesIcon,
  search: SearchIcon,
  stats: StatsIcon,
  play: PlayIcon,
  pause: PauseIcon,
  next: NextIcon,
  last: LastIcon,
  repeat: RepeatIcon,
  speaker: SpeakerIcon,
  heart: HeartIcon,
  'heart-outline': HeartOutlineIcon,
  check: CheckIcon,
  'check-double': CheckDoubleIcon,
  'plus': PlusIcon,
  clock: ClockIcon,
  send: SendIcon,
  paperclip: PaperclipIcon,
  alert: AlertIcon,
  ...WEATHER_ICONS,
  logo: LogoIcon,
  // The Portuguese course's tabs.
  today: HomeIcon,
  rewards: HeartIcon,
  practice: CheckDoubleIcon,
  units: FilesIcon,
  tutor: SendIcon,
  year: StatsIcon,
};

export function Icon({name, size, color}) {
  const IconToRender = ICONS[name];

  return IconToRender ? <IconToRender size={size} color={color} /> : null;
}
