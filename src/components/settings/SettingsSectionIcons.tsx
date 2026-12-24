import type { ComponentType } from "react";
import type { SettingsSectionId } from "./SettingsSections";
import {
  AppearanceIcon,
  AssistantsIcon,
  ConnectionsIcon,
  DataBackupsIcon,
  GeneralIcon,
  GenerationIcon,
  HotkeysIcon,
  PersonasIcon,
  SystemPromptsIcon,
  VoiceIcon,
  type IconProps,
} from "../ui/Icons";

interface SettingsSectionIconProps {
  sectionId: SettingsSectionId;
  className?: string;
}

const SECTION_ICON_MAP: Record<SettingsSectionId, ComponentType<IconProps>> = {
  general: GeneralIcon,
  appearance: AppearanceIcon,
  personas: PersonasIcon,
  keybindings: HotkeysIcon,
  connections: ConnectionsIcon,
  generation: GenerationIcon,
  prompts: SystemPromptsIcon,
  assistants: AssistantsIcon,
  voice: VoiceIcon,
  data: DataBackupsIcon,
};

export function SettingsSectionIcon({
  sectionId,
  className = "w-[15px] h-[15px] shrink-0",
}: SettingsSectionIconProps) {
  const Icon = SECTION_ICON_MAP[sectionId];
  return <Icon className={className} />;
}
