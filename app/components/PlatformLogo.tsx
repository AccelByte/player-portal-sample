import { AmazonLogoIcon, GameControllerIcon, type Icon } from '@phosphor-icons/react'
import apple from '~/assets/icons/apple.svg'
import discord from '~/assets/icons/discord.svg'
import epicgames from '~/assets/icons/epicgames.svg'
import facebook from '~/assets/icons/fb.svg'
import google from '~/assets/icons/google.svg'
import metaQuest from '~/assets/icons/meta-quest.svg'
import microsoft from '~/assets/icons/microsoft.svg'
import psn from '~/assets/icons/psn.svg'
import snapchat from '~/assets/icons/snapchat.svg'
import steam from '~/assets/icons/steam.svg'
import twitch from '~/assets/icons/twitch.svg'
import xbox from '~/assets/icons/xbox.svg'

/** Logos from the AccelByte Admin Portal (app/assets/icons). */
const IMAGES: Record<string, string> = {
  google,
  twitch,
  discord,
  steamopenid: steam,
  steam,
  epicgames,
  facebook,
  xblweb: xbox,
  ps4web: psn,
  oculusweb: metaQuest,
  snapchat,
  azure: microsoft,
  apple
}

const ICONS: Record<string, Icon> = {
  amazon: AmazonLogoIcon
}

/** A platform's logo. Platforms without one get a game controller. */
export function PlatformLogo({ platformId, size = 20 }: { platformId: string; size?: number }) {
  const image = IMAGES[platformId]
  if (image) return <img src={image} alt="" width={size} height={size} className="object-contain" style={{ width: size, height: size }} />
  const PlatformIcon = ICONS[platformId] ?? GameControllerIcon
  return <PlatformIcon aria-hidden size={size} weight="bold" />
}
