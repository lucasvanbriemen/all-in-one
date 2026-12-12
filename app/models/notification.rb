class Notification < ApplicationRecord
  scope :unread, -> { where(read: false) }
  # Silent ones (from muted chats) still mark the chat unread, but send no push and stay off the home screen.
  scope :audible, -> { where(silent: false) }

  # Set on chat messages, so the push can show who wrote it (see #communication).
  belongs_to :sender, class_name: "Contact", optional: true

  after_create_commit -> { PushNotificationJob.perform_later(id) unless silent }
  # Read out loud at home by the speaker (see Assistant::Announcer).
  after_create_commit -> { Assistant::Announcer.notification_arrived(self) }

  def source_top_level
    self[:source].to_s.split(".").first
  end

  # What the apps' notification service extension needs to turn a chat push
  # into a communication notification, which shows the sender's picture
  # instead of the app icon (and the group's, in a group chat). Nil for
  # anything that isn't a chat message. Avatar links must load without the
  # API token: the extension runs outside the app.
  def communication
    return nil unless sender

    _, service, chat_id = self[:source].to_s.split(".", 3)
    channel = Channel.find_by(id: chat_id)
    group = channel && !channel.direct_chat?

    {
      service: service,
      conversation_id: chat_id,
      sender_id: sender.id,
      sender_name: sender.display_name.presence || title,
      sender_avatar_url: sender.avatar_url,
      group_name: (channel.display_name if group),
      group_avatar_url: (channel.avatar_url if group)
    }.compact
  end
end
