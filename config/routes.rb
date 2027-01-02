Rails.application.routes.draw do
  # Define your application routes per the DSL in https://guides.rubyonrails.org/routing.html

  # Reveal health status on /up that returns 200 if the app boots with no exceptions, otherwise 500.
  # Can be used by load balancers and uptime monitors to verify that the app is live.

  get "/up", to: "account#up", as: :up

  get "/email/:path", to: "emails#index", as: :mailbox
  get "/emails/:id", to: "emails#show", as: :email
  post "/emails/:id/mark_as_read", to: "emails#mark_as_read", as: :mark_email_as_read
  get "/email_attachments/:id", to: "email_attachments#show", as: :email_attachment

  get "/weather", to: "weather#index", as: :weather

  get "/reminders", to: "reminders#index", as: :reminders
  post "/reminders", to: "reminders#create", as: :create_reminder
  post "/reminders/:id", to: "reminders#update", as: :update_reminder

  get "/server_data", to: "server#index", as: :server_data
  get "/notifications", to: "notification#index", as: :notifications
  get "/notifications/stacks", to: "notification#stacks", as: :notification_stacks
  post "/notifications/mark_as_read", to: "notification#mark_source_as_read", as: :mark_notification_source_as_read

  get "/money/connect", to: "money#connect", as: :money_connect
  get "/money/callback", to: "money#callback", as: :money_callback
  get "/money", to: "money#show", as: :money
  get "/money/overview", to: "money#list_overview", as: :money_overview
  get "/money/transactions/uncategorized", to: "money#uncategorized_transactions", as: :money_uncategorized_transactions
  post "/money/transactions/:id", to: "money#categorize_transaction", as: :money_categorize_transaction

  get "/music", to: "music#index", as: :music
  get "/music/stats", to: "plays#show", as: :plays_stats
  post "/music/stats/create", to: "plays#create", as: :plays_stats_create
  get "/music/search", to: "music#search", as: :search
  get "/music/speakers", to: "music_speakers#show", as: :music_speakers
  post "/music/speakers/:command", to: "music_speakers#update", as: :music_speakers_command
  get "/get-mp3/:id", to: "music#show", as: :get_mp3
  get "/get-mp3/:id/prepare", to: "music#prepare_song", as: :prepare_music
  post "/music/:id/toggle-liked", to: "music#toggle_favorite", as: :toggle_music_favorite
  post "/notifications/:id/mark_as_read", to: "notification#update", as: :mark_notification_as_read
  post "/device_tokens", to: "device_tokens#create", as: :device_tokens
  post "/device_tokens/:id/active", to: "device_tokens#active", as: :active_device_token, constraints: { id: /[^\/]+/ }
  delete "/device_tokens/:id", to: "device_tokens#destroy", as: :device_token, constraints: { id: /[^\/]+/ }

  post "/slack/webhook", to: "slack#create", as: :slack_webhook
  get "/channels", to: "channels#index", as: :channels
  get "/channels/:id", to: "channels#show", as: :channel, constraints: { id: /[^\/]+/ }
  post "/channels/:id/mark_as_read", to: "channels#mark_as_read", as: :mark_channel_as_read, constraints: { id: /[^\/]+/ }
  post "/channels/:id/dismiss", to: "channels#dismiss", as: :dismiss_channel, constraints: { id: /[^\/]+/ }
  get "/channels/:id/messages", to: "messages#show", as: :channel_messages, constraints: { id: /[^\/]+/ }
  get "/channels/:id/messages/:message_id/replies", to: "messages#replies", as: :channel_message_replies, constraints: { id: /[^\/]+/, message_id: /[^\/]+/ }
  post "/channels/:id/messages", to: "messages#new", as: :channel_messages_create, constraints: { id: /[^\/]+/ }
  post "/channels/:id/messages/:message_id/reactions", to: "messages#react", as: :channel_message_reactions, constraints: { id: /[^\/]+/, message_id: /[^\/]+/ }
  delete "/channels/:id/messages/:message_id/reactions", to: "messages#react", constraints: { id: /[^\/]+/, message_id: /[^\/]+/ }
  post "/channels/:id/files", to: "messages#upload", as: :channel_files_create, constraints: { id: /[^\/]+/ }
  post "/channels/:id/gifs", to: "gifs#create", as: :channel_gifs_create, constraints: { id: /[^\/]+/ }
  get "/gifs", to: "gifs#index", as: :gifs
  get "/slack/emoji", to: "slack#emoji", as: :slack_emoji
  get "/slack/contacts", to: "slack#contacts", as: :slack_contacts
  get "/file/:id", to: "files#show", as: :file

  post "/whatsapp/webhook", to: "whatsapp/webhooks#create", as: :whatsapp_webhook
  get "/whatsapp/status", to: "whatsapp#status", as: :whatsapp_status
  get "/whatsapp/pair", to: "whatsapp#pair", as: :whatsapp_pair
  get "/whatsapp/avatars/:jid", to: "whatsapp#avatar", as: :whatsapp_avatar, constraints: { jid: /[^\/]+/ }, format: false

  get "/frame", to: "frame#show", as: :frame
  get "/display", to: "display#show", as: :display
  get "/display/status", to: "display#status", as: :display_status

  get "/tv/player/frame", to: "tv_player#frame", as: :tv_player_frame
  get "/tv/player/:imdb_id", to: "tv_player#show", as: :tv_player, constraints: { imdb_id: /tt\d+/ }

  get "/privacy", to: "account#privacy", as: :privacy

  get "meta_data", to: "account#show"

  get "/github/organizations", to: "github/organizations#index", as: :github_organizations
  get "/github/items", to: "github/items#index", as: :github_items

  get "/lights", to: "lights#index", as: :lights_index
  post "/lights/devices/:slug", to: "lights#update_device", as: :lights_device
  post "/lights/rooms/:slug", to: "lights#update_room", as: :lights_room
  post "/lights/all", to: "lights#update_all", as: :lights_all
  post "/lights/scenes", to: "lights#apply_scene", as: :lights_scenes
  post "/lights/guests", to: "lights#update_guests", as: :lights_guests

  post "/lights/events", to: "lights/events#create", as: :lights_events

  post "/ai/chat", to: "ai#chat", as: :ai_chat
  post "/ai/reset", to: "ai#reset", as: :ai_reset

  # Jarvis through Siri, with its own secret.
  post "/assistant/ask", to: "assistant#ask", as: :assistant_ask
  post "/assistant/reset", to: "assistant#reset", as: :assistant_reset

  get "/alarms", to: "alarms#index", as: :alarms
  post "/alarms", to: "alarms#create"
  post "/alarms/snooze", to: "alarms#snooze", as: :snooze_alarm
  delete "/alarms/:id", to: "alarms#destroy", as: :alarm
  post "/phone/events", to: "phone_events#create", as: :phone_events
  get "/driving", to: "driving#index", as: :driving

  get "/portuguese", to: "portuguese#show", as: :portuguese
  post "/portuguese/today", to: "portuguese#today", as: :portuguese_today
  get "/portuguese/year", to: "portuguese#year", as: :portuguese_year
  get "/portuguese/units", to: "portuguese#units", as: :portuguese_units
  get "/portuguese/units/:number", to: "portuguese#unit", as: :portuguese_unit, constraints: { number: /\d+/ }
  post "/portuguese/units/:number/listening", to: "portuguese#listening", as: :portuguese_listening, constraints: { number: /\d+/ }
  post "/portuguese/cards/:key/review", to: "portuguese#review", as: :portuguese_review
  post "/portuguese/cards/:key/known", to: "portuguese#known", as: :portuguese_known
  post "/portuguese/cards/:key/help", to: "portuguese#help", as: :portuguese_help
  post "/portuguese/tutor/start", to: "portuguese#tutor_start", as: :portuguese_tutor_start
  post "/portuguese/tutor/say", to: "portuguese#tutor_say", as: :portuguese_tutor_say
  post "/portuguese/tutor/judge", to: "portuguese#tutor_judge", as: :portuguese_tutor_judge
  post "/portuguese/tutor/reset", to: "portuguese#tutor_reset", as: :portuguese_tutor_reset
  post "/portuguese/story", to: "portuguese#story", as: :portuguese_story
  post "/portuguese/steps/:key/complete", to: "portuguese#complete_step", as: :portuguese_complete_step
  post "/portuguese/steps/:key/skip", to: "portuguese#skip_step", as: :portuguese_skip_step
  post "/portuguese/chest", to: "portuguese#open_chest", as: :portuguese_chest
  get "/portuguese/rewards", to: "portuguese#trophies", as: :portuguese_rewards
  post "/portuguese/goal", to: "portuguese#goal", as: :portuguese_goal

  get "/search", to: "search#index"
  post "/search/picks", to: "search_picks#create"
end
