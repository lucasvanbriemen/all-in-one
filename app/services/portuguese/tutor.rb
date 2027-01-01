module Portuguese
  # The Claude tutor (ai-connector's "portuguese" mode): role-plays a lesson's speaking task and judges it,
  # chats freely, writes short stories from phrases you know, and explains phrases you keep forgetting.
  # Every conversation starts with a [Lesson: ...] note so Claude knows your level.
  class Tutor
    MODE = "portuguese".freeze
    KNOWN_SAMPLE = 60

    def initialize(progress = Progress.new)
      @progress = progress
    end

    def self.new_conversation = "pt-#{SecureRandom.hex(8)}"

    # kind: "task" (the lesson's speaking task) or "chat".
    def start(kind:, unit_number:)
      unit = Course.unit(unit_number) or raise ActiveRecord::RecordNotFound, "no lesson #{unit_number}"
      conversation = self.class.new_conversation
      instruction =
        if kind == "task"
          speaking = unit["speaking"]
          <<~TEXT
            Role-play for the lesson's speaking task. You play #{speaking['tutor_role']}.
            The learner's task: #{speaking['task']}
            They must (don't show this list): #{speaking['checklist'].join('; ')}.
            Start now with your first line, in character, in simple Portuguese.
          TEXT
        else
          "A free, relaxed conversation about everyday life at the learner's level, using this lesson's theme when it fits. Start with a simple question."
        end
      { conversation: conversation, reply: ask(conversation, lesson_note(unit, instruction)) }
    end

    def say(conversation, message) = ask(conversation, message)

    # Whether the role-play so far passes the lesson's speaking task.
    def judge(conversation, unit_number)
      unit = Course.unit(unit_number) or raise ActiveRecord::RecordNotFound, "no lesson #{unit_number}"
      checklist = unit["speaking"]["checklist"]
      answer = json(ask(conversation, <<~TEXT))
        [Lesson: the role-play is over. Judge only what the learner wrote in this conversation against: #{checklist.join('; ')}.
        They pass when every point was done understandably; mistakes are fine, spelling never counts.
        Answer with only JSON: {"passed": true or false, "feedback": "two short, kind English sentences", "missing": ["points not done yet"]}]
      TEXT
      passed = answer["passed"] == true
      @progress.speaking!(unit["number"], passed: passed, feedback: answer["feedback"].to_s)
      @progress.mark_done!("tutor")
      { passed: passed, feedback: answer["feedback"].to_s, missing: Array(answer["missing"]).map(&:to_s) }
    end

    # A short story built from phrases you've already met, with three questions.
    def story(unit_number)
      unit = Course.unit(unit_number) or raise ActiveRecord::RecordNotFound, "no lesson #{unit_number}"
      once(lesson_note(unit, <<~TEXT)) { |reply| json(reply) }
        Write a very short story or everyday scene (6 to 9 short sentences) for listening practice. Use almost only the phrases and
        words the learner knows (listed above), plus this lesson's theme; at most 3 new words. Natural European Portuguese.
        Answer with only JSON: {"title": "Portuguese title", "lines": [{"pt": "...", "en": "..."}],
        "questions": [{"question": "English question", "options": ["three", "English", "options"], "answer": 0}]} with 3 questions.
      TEXT
    end

    # Help with a phrase you keep forgetting: how it breaks down, how it sounds, and a way to remember it.
    def help(key)
      phrase = Course.card(key) or raise ActiveRecord::RecordNotFound, "no phrase #{key}"
      once(<<~TEXT) { |reply| reply }
        [Lesson: the learner keeps forgetting "#{phrase['pt']}" (#{phrase['en']}). In at most 5 short lines of plain English:
        break it into its parts, say how it sounds in Portugal (simple sound-alike spelling), and give one memory trick
        (a Dutch or English sound-alike only if it's real). Then one extra example: a Portuguese sentence and an "EN:" line.]
      TEXT
    end

    def reset(conversation) = Ai::Connector.reset(conversation: conversation)

    private

    def ask(conversation, message)
      Ai::Connector.chat(conversation: conversation, message: message, mode: MODE)["reply"].to_s
    end

    # A one-off question in a conversation of its own, closed straight after.
    def once(message)
      conversation = self.class.new_conversation
      yield ask(conversation, message)
    ensure
      Ai::Connector.reset(conversation: conversation) rescue nil
    end

    def lesson_note(unit, instruction)
      known = Card.order(last_review_at: :desc).limit(KNOWN_SAMPLE).pluck(:key).filter_map { |key| Course.card(key)&.dig("pt") }
      known = unit["phrases"].first(15).map { |phrase| phrase["pt"] } if known.empty?
      <<~TEXT
        [Lesson: unit #{unit['number']}, "#{unit['title']}" (goal: #{unit['goal']}). Grammar point: #{unit.dig('grammar', 'title')}.
        Phrases the learner knows: #{known.join(' | ')}
        #{instruction.strip}]
      TEXT
    end

    def json(reply)
      JSON.parse(reply[/\{.*\}/m].to_s)
    rescue JSON::ParserError
      raise Ai::Connector::Error.new(502, "the tutor didn't answer in the expected format, try again")
    end
  end
end
