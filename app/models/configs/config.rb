module Config
  CONFIG = {
    home: HomepageConfig::GROUPS,
    email: MailboxConfig::GROUPS,
    music: MusicConfig::GROUPS,
    money: MoneyConfig::GROUPS,
    messages: MessagesConfig::GROUPS,
    lights: LightsConfig::GROUPS,
    ai: AiConfig::GROUPS,
    portuguese: PortugueseConfig::GROUPS
  }.freeze

  ALLOWED_PLATFORMS = {
    home: HomepageConfig::ALLOWED_PLATFORMS,
    email: MailboxConfig::ALLOWED_PLATFORMS,
    music: MusicConfig::ALLOWED_PLATFORMS,
    money: MoneyConfig::ALLOWED_PLATFORMS,
    messages: MessagesConfig::ALLOWED_PLATFORMS,
    lights: LightsConfig::ALLOWED_PLATFORMS,
    ai: AiConfig::ALLOWED_PLATFORMS,
    portuguese: PortugueseConfig::ALLOWED_PLATFORMS
  }.freeze
end
