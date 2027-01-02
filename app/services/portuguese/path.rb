module Portuguese
  # The path: every lesson as a row of small steps, done one after the other. New phrases come in
  # batches between the other steps, so each day feels a bit different:
  #
  #   meet the lesson → phrases 1 → grammar → phrases 2 → dialogue → phrases 3, 4 … → listening check → story → speaking task
  #
  # Some steps are ticked off by hand (MANUAL, kept in portuguese_steps); phrase steps are done once all their
  # phrases are introduced, the listening check once it's passed, the speaking task once it's passed or skipped.
  class Path
    TITLES = {
      "intro" => "Meet the lesson", "phrases" => "New phrases", "grammar" => "Grammar bite", "dialogue" => "Dialogue",
      "listening" => "Listening check", "story" => "Story time", "speaking" => "Speaking task"
    }.freeze
    MANUAL = %w[intro grammar dialogue story].freeze

    def self.key(number, kind, index = nil) = [ "u#{number}", kind, index ].compact.join("-")

    # The steps of a lesson, without progress.
    def self.layout(unit)
      number = unit["number"]
      batches = unit["phrases"].each_slice(PortugueseConfig::PHRASES_PER_STEP).to_a
      steps = [ entry(number, "intro") ]
      batches.each_with_index do |batch, i|
        title = batches.size > 1 ? "#{TITLES['phrases']} #{i + 1} of #{batches.size}" : TITLES["phrases"]
        steps << entry(number, "phrases", i + 1).merge(title: title, phrases: batch.map { |phrase| phrase["key"] })
        steps << entry(number, "grammar") if i.zero?
        steps << entry(number, "dialogue") if i == 1
      end
      steps << entry(number, "grammar") if batches.empty?
      steps << entry(number, "dialogue") if batches.size < 2
      steps + %w[listening story speaking].map { |kind| entry(number, kind) }
    end

    def self.entry(number, kind, index = nil)
      { key: key(number, kind, index), unit: number, kind: kind, title: TITLES[kind], xp: PortugueseConfig::STEP_XP[kind] }
    end

    # The unit number and kind in a step key, or nil for something that isn't one.
    def self.parse(key)
      match = key.to_s.match(/\Au(\d+)-(#{TITLES.keys.join('|')})(?:-(\d+))?\z/) or return nil
      { unit: match[1].to_i, kind: match[2], index: match[3]&.to_i }
    end

    # introduced: the set of card keys seen; steps: Step rows by key; progress: UnitProgress rows by number.
    def initialize(introduced:, steps:, progress:)
      @introduced = introduced
      @steps = steps
      @progress = progress
    end

    # The lesson's steps with done (true/false) and, for phrase steps, how many are introduced.
    def steps_for(unit)
      row = @progress[unit["number"]]
      self.class.layout(unit).map do |step|
        record = @steps[step[:key]]
        case step[:kind]
        when "phrases"
          seen = step[:phrases].count { |key| @introduced.include?(key) }
          step.merge(done: seen == step[:phrases].size, count: seen, size: step[:phrases].size)
        when "listening" then step.merge(done: row&.listening_passed? || false, score: row&.listening_score)
        when "speaking"
          step.merge(done: row&.speaking_passed? || record&.skipped || false, skipped: record&.skipped || false,
                     attempts: record&.attempts.to_i, can_skip: record&.attempts.to_i >= PortugueseConfig::SPEAKING_SKIP_AFTER)
        else step.merge(done: record&.done? || false)
        end
      end
    end
  end
end
