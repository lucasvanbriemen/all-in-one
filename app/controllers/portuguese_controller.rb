# The Portuguese course: today's plan, flashcards, lessons, the tutor and the year (Portuguese::Progress, Portuguese::Tutor).
class PortugueseController < ApplicationController
  rescue_from Ai::Connector::Error do |error|
    render json: { error: error.message }, status: error.status
  end
  rescue_from ActiveRecord::RecordNotFound do |error|
    render json: { error: error.message }, status: :not_found
  end

  # GET /portuguese: today's plan.
  def show
    render json: progress.plan
  end

  # GET /portuguese/units
  def units
    render json: { units: progress.units, current: progress.current_unit[:number] }
  end

  # GET /portuguese/units/:number: the whole lesson, with how well each phrase is known.
  def unit
    unit = Portuguese::Course.unit(params[:number]) or raise ActiveRecord::RecordNotFound, "no lesson #{params[:number]}"
    cards = Portuguese::Card.where(unit: unit["number"]).index_by(&:key)
    phrases = unit["phrases"].map do |phrase|
      card = cards[phrase["key"]]
      phrase.slice("key", "pt", "en", "note").merge(
        started: card.present?, known: card&.known? || false, leech: card&.leech? || false,
        due_on: card&.due_at&.in_time_zone(Portuguese::Progress.zone)&.to_date
      )
    end
    render json: unit.merge("phrases" => phrases, "progress" => progress.units.find { |entry| entry[:number] == unit["number"] })
  end

  # POST /portuguese/cards/:key/review { grade: 1-4, seconds }
  def review
    card = progress.review!(params[:key], params.require(:grade), seconds: params[:seconds])
    render json: { key: card.key, due_on: card.due_at.in_time_zone(Portuguese::Progress.zone).to_date, reps: card.reps }
  end

  # POST /portuguese/cards/:key/known
  def known
    card = progress.known!(params[:key])
    render json: { key: card.key, due_on: card.due_at.in_time_zone(Portuguese::Progress.zone).to_date }
  end

  # POST /portuguese/units/:number/listening { correct, total }
  def listening
    score = progress.listening!(params[:number].to_i, correct: params[:correct], total: params[:total])
    render json: { score: score, passed: score >= PortugueseConfig::LISTENING_PASS }
  end

  # POST /portuguese/today { done: "shadowing" } or { undo: "friend" } or { minutes: 1 }
  def today
    if (activity = params[:done].presence)
      return head :unprocessable_entity unless Portuguese::Day::ACTIVITIES.include?(activity)
      progress.mark_done!(activity)
    end
    if (activity = params[:undo].presence)
      day = progress.day
      day.update!(done: day.done_list - [ activity ])
    end
    progress.add_minutes!(params[:minutes]) if params[:minutes].present?
    render json: progress.plan
  end

  # GET /portuguese/year?year=2027
  def year
    render json: progress.year((params[:year] || progress.today.year).to_i)
  end

  # POST /portuguese/tutor/start { kind: "task" | "chat", unit }
  def tutor_start
    render json: tutor.start(kind: params[:kind].to_s, unit_number: params.require(:unit))
  end

  # POST /portuguese/tutor/say { conversation, message }
  def tutor_say
    render json: { reply: tutor.say(conversation, params.require(:message).to_s) }
  end

  # POST /portuguese/tutor/judge { conversation, unit }
  def tutor_judge
    render json: tutor.judge(conversation, params.require(:unit))
  end

  # POST /portuguese/tutor/reset { conversation }
  def tutor_reset
    tutor.reset(conversation)
    head :ok
  end

  # POST /portuguese/story { unit }
  def story
    render json: tutor.story(params.require(:unit))
  end

  # POST /portuguese/cards/:key/help
  def help
    render json: { help: tutor.help(params[:key]) }
  end

  private

  def progress = @progress ||= Portuguese::Progress.new
  def tutor = Portuguese::Tutor.new(progress)

  # Only conversations the tutor handed out.
  def conversation
    params.require(:conversation).to_s.tap { |id| raise ActionController::BadRequest, "unknown conversation" unless id.match?(/\Apt-\h{16}\z/) }
  end
end
