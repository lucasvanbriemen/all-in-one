# A push in the morning and one in the evening while the day's Portuguese goal isn't reached yet
# (config/recurring.yml). Tapping it opens the path. Each goes out at most once a day.
class PortugueseReminderJob < ApplicationJob
  queue_as :default

  MORNING = [
    [ "☀️ Bom dia!", "%{cards} cards and your next step are waiting. Five minutes gets you going." ],
    [ "🥐 Bom dia, Lucas!", "A galão, a pastel de nata and %{cards} cards. Your Portuguese is ready when you are." ],
    [ "🇵🇹 Olá!", "Today's step: %{step}. Tap to start." ],
    [ "🚋 Next stop: %{next}", "%{to_go} XP to go on your trip through Portugal." ]
  ].freeze

  EVENING = [
    [ "🔥 Your %{streak}-day streak ends at midnight", "%{left} XP left today. A round of cards is enough." ],
    [ "🌙 Boa noite!", "Still %{left} XP to today's goal. Five minutes, and the streak lives on." ],
    [ "🥮 Don't waste a pastel de nata", "%{left} XP to go today. Your freezes are for real emergencies." ]
  ].freeze

  EVENING_NO_STREAK = [
    [ "🌙 Boa noite!", "No Portuguese yet today. %{cards} cards are waiting: start a new streak tonight." ],
    [ "🇵🇹 Still time for Portuguese", "Today's step: %{step}. Ten minutes before bed?" ]
  ].freeze

  def perform(moment)
    progress = Portuguese::Progress.new
    return unless %w[morning evening].include?(moment)
    return if Portuguese::Day.find_by(date: progress.today)&.goal_met_at
    return unless Portuguese::Reward.once("reminder", "#{moment}-#{progress.today}")

    summary = progress.game.summary
    facts = {
      cards: progress.backlog + progress.pace[:new_today],
      step: progress.current_step&.dig(:title)&.downcase || "a round of cards",
      streak: summary[:streak],
      left: [ summary[:goal] - summary[:today_xp], 1 ].max,
      next: summary[:level][:next] || "Porto",
      to_go: summary[:level][:to] ? summary[:level][:to] - summary[:total_xp] : 0
    }
    options =
      if moment == "morning" then summary[:level][:next] ? MORNING : MORNING.first(3)
      elsif summary[:streak].positive? then summary[:freezes].positive? ? EVENING : EVENING.first(2)
      else EVENING_NO_STREAK
      end
    title, body = options[progress.today.yday % options.size].map { |text| format(text, facts) }

    Notification.create!(title: title, body: body, source: PortugueseConfig::REMINDER_SOURCE)
  end
end
