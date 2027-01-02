# This file is auto-generated from the current state of the database. Instead
# of editing this file, please use the migrations feature of Active Record to
# incrementally modify your database, and then regenerate this schema definition.
#
# This file is the source Rails uses to define your schema when running `bin/rails
# db:schema:load`. When creating a new database, `bin/rails db:schema:load` tends to
# be faster and is potentially less error prone than running all of your
# migrations from scratch. Old migrations may fail to apply correctly if those
# migrations use external dependencies or application code.
#
# It's strongly recommended that you check this file into your version control system.

ActiveRecord::Schema[8.0].define(version: 2027_01_02_120000) do
  create_table "alarms", charset: "utf8mb4", collation: "utf8mb4_general_ci", force: :cascade do |t|
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "time", null: false
    t.text "weekdays", null: false
    t.boolean "enabled", default: true, null: false
    t.string "label"
    t.date "last_fired_on"
  end

  create_table "bank_accounts", charset: "utf8mb4", collation: "utf8mb4_general_ci", force: :cascade do |t|
    t.bigint "bank_connection_id", null: false
    t.string "uid", null: false
    t.string "iban", null: false
    t.string "name"
    t.string "product"
    t.string "currency", null: false
    t.decimal "balance_amount", precision: 12, scale: 2
    t.string "balance_type"
    t.datetime "balance_updated_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["bank_connection_id"], name: "index_bank_accounts_on_bank_connection_id"
  end

  create_table "bank_connections", charset: "utf8mb4", collation: "utf8mb4_general_ci", force: :cascade do |t|
    t.string "session_id", null: false
    t.string "aspsp_name", null: false
    t.string "aspsp_country", null: false
    t.datetime "valid_until", null: false
    t.datetime "last_synced_at"
    t.text "last_sync_error"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
  end

  create_table "bank_transactions", charset: "utf8mb4", collation: "utf8mb4_general_ci", force: :cascade do |t|
    t.bigint "bank_account_id", null: false
    t.string "entry_reference", null: false
    t.date "booking_date", null: false
    t.date "value_date"
    t.decimal "amount", precision: 12, scale: 2, null: false
    t.string "currency", null: false
    t.text "description"
    t.string "counterparty_name"
    t.string "counterparty_iban"
    t.string "transaction_type"
    t.string "status", null: false
    t.string "category"
    t.text "raw", size: :long, collation: "utf8mb4_bin"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["bank_account_id"], name: "index_bank_transactions_on_bank_account_id"
    t.check_constraint "json_valid(`raw`)", name: "raw"
  end

  create_table "calendar_events", charset: "utf8mb4", collation: "utf8mb4_general_ci", force: :cascade do |t|
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "title", null: false
    t.text "description"
    t.string "location"
    t.datetime "starts_at", null: false
    t.datetime "ends_at"
    t.boolean "all_day", default: false, null: false
    t.string "source", default: "local", null: false
    t.string "calendar_id"
    t.string "calendar_name"
    t.string "external_id"
    t.string "color"
    t.string "html_link"
    t.index ["calendar_id", "external_id"], name: "index_calendar_events_on_calendar_id_and_external_id", unique: true
    t.index ["starts_at"], name: "index_calendar_events_on_starts_at"
  end

  create_table "channels", id: :string, charset: "utf8mb4", collation: "utf8mb4_general_ci", force: :cascade do |t|
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "type", null: false
    t.string "name"
    t.boolean "is_active", default: true, null: false
    t.boolean "is_private", default: false, null: false
    t.boolean "is_dm", default: false, null: false
    t.boolean "is_group_chat", default: false, null: false
    t.boolean "is_member", default: false, null: false
    t.string "contact_id"
    t.boolean "dismissed", default: false
    t.string "avatar_url"
    t.index ["contact_id"], name: "index_channels_on_contact_id"
  end

  create_table "contacts", id: :string, charset: "utf8mb4", collation: "utf8mb4_general_ci", force: :cascade do |t|
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "type", null: false
    t.string "name"
    t.string "avatar_url"
    t.boolean "is_active", default: true, null: false
    t.string "lid"
    t.index ["lid"], name: "index_contacts_on_lid"
  end

  create_table "conversations", charset: "utf8mb4", collation: "utf8mb4_general_ci", force: :cascade do |t|
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "provider", default: "slack", null: false
    t.bigint "slack_connection_id"
    t.string "external_id", null: false
    t.string "name"
    t.string "kind", null: false
    t.string "counterpart_id"
    t.boolean "is_member", default: true, null: false
    t.boolean "archived", default: false, null: false
    t.string "last_read"
    t.string "latest_ts"
    t.datetime "last_message_at"
    t.text "last_message_preview"
    t.integer "unread_count", default: 0, null: false
    t.index ["last_message_at"], name: "index_conversations_on_last_message_at"
    t.index ["provider", "external_id"], name: "index_conversations_on_provider_and_external_id", unique: true
    t.index ["slack_connection_id"], name: "index_conversations_on_slack_connection_id"
  end

  create_table "device_events", charset: "utf8mb4", collation: "utf8mb4_general_ci", force: :cascade do |t|
    t.string "device_id", null: false
    t.string "device_type"
    t.string "attribute_name", null: false
    t.text "value", size: :long, collation: "utf8mb4_bin"
    t.boolean "snapshot", default: false, null: false
    t.datetime "occurred_at", null: false
    t.datetime "created_at", null: false
    t.check_constraint "json_valid(`value`)", name: "value"
  end

  create_table "device_tokens", charset: "utf8mb4", collation: "utf8mb4_general_ci", force: :cascade do |t|
    t.string "token", null: false
    t.string "platform", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "topic"
    t.string "environment", default: "production", null: false
    t.datetime "last_active_at"
    t.index ["token"], name: "index_device_tokens_on_token", unique: true
  end

  create_table "email_attachments", id: { type: :string, limit: 36 }, charset: "utf8mb4", collation: "utf8mb4_general_ci", force: :cascade do |t|
    t.bigint "email_id", null: false, unsigned: true
    t.string "filename", null: false
    t.string "mimetype"
    t.bigint "size", default: 0, null: false
    t.string "content_id"
    t.boolean "inline", default: false, null: false
    t.string "path", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["email_id"], name: "index_email_attachments_on_email_id"
  end

  create_table "emails", id: { type: :bigint, unsigned: true }, charset: "utf8mb4", collation: "utf8mb4_unicode_ci", force: :cascade do |t|
    t.timestamp "created_at"
    t.timestamp "updated_at"
    t.string "subject"
    t.text "to", size: :long
    t.text "html_body", size: :long, null: false
    t.integer "profile_id", null: false
    t.string "sender_name"
    t.bigint "sender_id", unsigned: true
    t.string "message_id", comment: "RFC822 Message-ID, used to dedupe IMAP imports"
    t.index ["created_at"], name: "emails_created_at_index"
    t.index ["html_body"], name: "ft_html_body", type: :fulltext
    t.index ["profile_id", "message_id"], name: "emails_profile_message_id_unique", unique: true
    t.index ["sender_id"], name: "emails_sender_id_index"
    t.index ["subject", "html_body"], name: "ft_both", type: :fulltext
    t.index ["subject"], name: "emails_subject_index"
    t.index ["subject"], name: "ft_subject", type: :fulltext
  end

  create_table "file_uploads", id: { type: :string, limit: 36 }, charset: "utf8mb4", collation: "utf8mb4_general_ci", force: :cascade do |t|
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "path"
    t.string "message_id"
    t.string "name"
    t.string "mimetype"
    t.string "external_id"
    t.index ["message_id", "external_id"], name: "index_file_uploads_on_message_id_and_external_id", unique: true
  end

  create_table "google_calendar_connections", charset: "utf8mb4", collation: "utf8mb4_general_ci", force: :cascade do |t|
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "email", null: false
    t.text "access_token", null: false
    t.text "refresh_token", null: false
    t.datetime "token_expires_at", null: false
    t.text "sync_tokens", size: :long, collation: "utf8mb4_bin"
    t.datetime "last_synced_at"
    t.text "last_sync_error"
    t.index ["email"], name: "index_google_calendar_connections_on_email", unique: true
    t.check_constraint "json_valid(`sync_tokens`)", name: "sync_tokens"
  end

  create_table "imap_credentials", id: { type: :bigint, unsigned: true }, charset: "utf8mb4", collation: "utf8mb4_unicode_ci", force: :cascade do |t|
    t.timestamp "created_at"
    t.timestamp "updated_at"
    t.string "host", null: false
    t.integer "port", default: 993, null: false
    t.string "encryption", default: "ssl", null: false
    t.boolean "validate_cert", default: true, null: false
    t.string "username", null: false
    t.string "password", null: false
    t.bigint "profile_id", null: false, unsigned: true
    t.timestamp "last_fetched_at"
    t.text "last_fetch_error"
    t.integer "fetch_attempts", default: 0, null: false
    t.index ["last_fetched_at"], name: "imap_credentials_last_fetched_at_index"
  end

  create_table "message_reactions", charset: "utf8mb4", collation: "utf8mb4_general_ci", force: :cascade do |t|
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "message_id", null: false
    t.string "reaction"
    t.string "contact_id"
    t.index ["contact_id"], name: "fk_rails_83d3def53e"
  end

  create_table "messages", id: :string, charset: "utf8mb4", collation: "utf8mb4_general_ci", force: :cascade do |t|
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "type", null: false
    t.string "contact_id", null: false
    t.string "channel_id", null: false
    t.text "body"
    t.string "thread_id"
    t.string "quoted_message_id"
    t.string "message_secret"
    t.integer "status"
    t.index ["channel_id", "thread_id", "created_at"], name: "index_messages_on_channel_thread_created"
    t.index ["channel_id"], name: "index_messages_on_channel_id"
    t.index ["contact_id"], name: "index_messages_on_contact_id"
    t.index ["thread_id"], name: "index_messages_on_thread_id"
  end

  create_table "notifications", charset: "utf8mb4", collation: "utf8mb4_general_ci", force: :cascade do |t|
    t.string "title"
    t.text "body"
    t.text "source"
    t.boolean "read", default: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.boolean "silent", default: false, null: false
    t.string "sender_id"
  end

  create_table "portuguese_cards", charset: "utf8mb4", collation: "utf8mb4_general_ci", force: :cascade do |t|
    t.string "key", null: false
    t.integer "unit", null: false
    t.float "stability", null: false
    t.float "difficulty", null: false
    t.datetime "due_at", null: false
    t.datetime "last_review_at"
    t.integer "reps", default: 0, null: false
    t.integer "lapses", default: 0, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["due_at"], name: "index_portuguese_cards_on_due_at"
    t.index ["key"], name: "index_portuguese_cards_on_key", unique: true
  end

  create_table "portuguese_days", charset: "utf8mb4", collation: "utf8mb4_general_ci", force: :cascade do |t|
    t.date "date", null: false
    t.text "done", size: :long, collation: "utf8mb4_bin"
    t.integer "minutes", default: 0, null: false
    t.integer "xp", default: 0, null: false
    t.datetime "goal_met_at"
    t.boolean "freeze_used", default: false, null: false
    t.string "note"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["date"], name: "index_portuguese_days_on_date", unique: true
    t.check_constraint "json_valid(`done`)", name: "done"
  end

  create_table "portuguese_rewards", charset: "utf8mb4", collation: "utf8mb4_general_ci", force: :cascade do |t|
    t.string "kind", null: false
    t.string "key", null: false
    t.text "data", size: :long, collation: "utf8mb4_bin"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["kind", "key"], name: "index_portuguese_rewards_on_kind_and_key", unique: true
    t.check_constraint "json_valid(`data`)", name: "data"
  end

  create_table "portuguese_reviews", charset: "utf8mb4", collation: "utf8mb4_general_ci", force: :cascade do |t|
    t.string "card_key", null: false
    t.integer "grade", null: false
    t.boolean "first", default: false, null: false
    t.integer "seconds"
    t.datetime "reviewed_at", null: false
    t.index ["reviewed_at"], name: "index_portuguese_reviews_on_reviewed_at"
  end

  create_table "portuguese_steps", charset: "utf8mb4", collation: "utf8mb4_general_ci", force: :cascade do |t|
    t.string "key", null: false
    t.integer "unit", null: false
    t.datetime "completed_at"
    t.boolean "skipped", default: false, null: false
    t.integer "attempts", default: 0, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["key"], name: "index_portuguese_steps_on_key", unique: true
  end

  create_table "portuguese_units", charset: "utf8mb4", collation: "utf8mb4_general_ci", force: :cascade do |t|
    t.integer "number", null: false
    t.datetime "started_at"
    t.integer "listening_score"
    t.datetime "speaking_passed_at"
    t.text "speaking_feedback"
    t.datetime "completed_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["number"], name: "index_portuguese_units_on_number", unique: true
  end

  create_table "reminders", charset: "utf8mb4", collation: "utf8mb4_general_ci", force: :cascade do |t|
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "title"
    t.text "description"
    t.datetime "remind_at"
    t.boolean "completed", default: false
  end

  create_table "search_picks", charset: "utf8mb4", collation: "utf8mb4_general_ci", force: :cascade do |t|
    t.string "query", null: false
    t.string "source", null: false
    t.text "result", size: :long, null: false, collation: "utf8mb4_bin"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["created_at"], name: "index_search_picks_on_created_at"
    t.check_constraint "json_valid(`result`)", name: "result"
  end

  create_table "senders", id: { type: :bigint, unsigned: true }, charset: "utf8mb4", collation: "utf8mb4_unicode_ci", force: :cascade do |t|
    t.timestamp "created_at"
    t.timestamp "updated_at"
    t.string "email", null: false
    t.string "name"
    t.index ["email"], name: "sender_email_email_unique", unique: true
  end

  create_table "slack_emojis", primary_key: "name", id: :string, charset: "utf8mb4", collation: "utf8mb4_general_ci", force: :cascade do |t|
    t.string "url", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
  end

  create_table "wake_alarms", charset: "utf8mb4", collation: "utf8mb4_general_ci", force: :cascade do |t|
    t.datetime "wake_at", null: false
    t.boolean "daily", default: false, null: false
    t.boolean "sunrise", default: true, null: false
    t.datetime "fired_at"
    t.datetime "cancelled_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["wake_at"], name: "index_wake_alarms_on_wake_at"
  end

  create_table "whatsapp_connections", charset: "utf8mb4", collation: "utf8mb4_general_ci", force: :cascade do |t|
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "status", default: "unknown", null: false
    t.string "me_jid"
    t.string "me_lid"
    t.string "me_name"
    t.string "pairing_code"
    t.string "last_error"
    t.datetime "connected_at"
  end

  add_foreign_key "bank_accounts", "bank_connections"
  add_foreign_key "bank_transactions", "bank_accounts"
  add_foreign_key "email_attachments", "emails", on_delete: :cascade
  add_foreign_key "emails", "senders", name: "emails_sender_id_foreign", on_delete: :nullify
  add_foreign_key "message_reactions", "contacts"
  add_foreign_key "messages", "channels"
  add_foreign_key "messages", "contacts"
end
